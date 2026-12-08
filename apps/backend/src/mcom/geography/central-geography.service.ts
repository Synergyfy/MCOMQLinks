import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface CentralCity {
  id: string;
  name: string;
  region: string | null;
  country: string;
  gssCode: string | null;
}

export interface CentralBorough {
  id: string;
  cityId: string | null;
  name: string;
  gssCode: string | null;
}

export interface CentralHighStreet {
  id: string;
  cityId: string | null;
  boroughId: string | null;
  name: string;
  borough: string;
  lat: number | null;
  lng: number | null;
  gssCode: string | null;
}

export interface CentralLocalMall {
  id: string;
  cityId: string | null;
  boroughId: string | null;
  highStreetId: string | null;
  name: string;
  slug: string;
  borough: string;
  postcodes: string[];
  status: string;
}

export interface CentralGeographySnapshot {
  version: number;
  generatedAt: string;
  cities: CentralCity[];
  boroughs: CentralBorough[];
  highStreets: CentralHighStreet[];
  localMalls: CentralLocalMall[];
}

export interface CentralHighStreetOption extends CentralHighStreet {
  cityName: string | null;
  country: string;
  boroughName: string;
  localMalls: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    postcodes: string[];
  }>;
  postcodes: string[];
  alreadyAdded: boolean;
  hasRotator: boolean;
}

const DEFAULT_SNAPSHOT_TTL_MS = 5 * 60 * 1000;
const MAX_HIGH_STREET_OPTIONS = 500;

/**
 * Reads Central Hub's read-only geography snapshot so MCOM Links can use the
 * same city → borough → high street → local mall hierarchy that Central
 * assigns to businesses.
 *
 * The snapshot is held in memory for a short period and never used as the
 * source of a business location assignment: the assignment itself always comes
 * from the SSO identity payload or an explicit admin selection.
 */
@Injectable()
export class CentralGeographyService {
  private readonly logger = new Logger(CentralGeographyService.name);
  private snapshot: CentralGeographySnapshot | null = null;
  private snapshotFetchedAt = 0;
  private snapshotTtlMs = DEFAULT_SNAPSHOT_TTL_MS;

  constructor(private readonly prisma: PrismaService) {}

  private centralUrl(): string {
    return (
      process.env.MCOM_SOLUTIONS_URL || 'https://auth.mcomsolutions.com'
    ).replace(/\/+$/, '');
  }

  private clientId(): string {
    return process.env.MCOM_CLIENT_ID || 'mcom-links';
  }

  private hmacSecret(): string {
    return process.env.MCOM_HMAC_SECRET || '';
  }

  private authHeaders(): Record<string, string> {
    const secret = this.hmacSecret();
    if (!secret) {
      throw new ServiceUnavailableException(
        'Central Hub geography is unavailable: MCOM_HMAC_SECRET is not configured',
      );
    }

    // The geography endpoint is a GET, so the signed body is empty.
    const signature =
      'sha256=' +
      crypto.createHmac('sha256', secret).update('').digest('hex');

    return {
      'X-Mcom-Client-ID': this.clientId(),
      'X-Mcom-Signature': signature,
    };
  }

  async getSnapshot(force = false): Promise<CentralGeographySnapshot> {
    if (
      !force &&
      this.snapshot &&
      Date.now() - this.snapshotFetchedAt < this.snapshotTtlMs
    ) {
      return this.snapshot;
    }

    try {
      const response = await axios.get(
        `${this.centralUrl()}/api/v1/data/geography`,
        {
          headers: this.authHeaders(),
          timeout: 20_000,
        },
      );

      const payload = response.data?.data;
      if (
        !payload ||
        !Array.isArray(payload.cities) ||
        !Array.isArray(payload.boroughs) ||
        !Array.isArray(payload.highStreets) ||
        !Array.isArray(payload.localMalls)
      ) {
        throw new Error('Central Hub returned an invalid geography snapshot');
      }

      this.snapshot = payload as CentralGeographySnapshot;
      this.snapshotFetchedAt = Date.now();
      return this.snapshot;
    } catch (error) {
      this.logger.error(
        `Failed to load Central Hub geography: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      // A stale snapshot is better than no options for admin selection.
      if (this.snapshot) return this.snapshot;

      throw new ServiceUnavailableException(
        'Could not load cities, boroughs and high streets from Central Hub. Please try again.',
      );
    }
  }

  async listCities(): Promise<CentralCity[]> {
    return (await this.getSnapshot()).cities;
  }

  async listBoroughs(cityId?: string): Promise<CentralBorough[]> {
    const boroughs = (await this.getSnapshot()).boroughs;
    return cityId
      ? boroughs.filter((borough) => borough.cityId === cityId)
      : boroughs;
  }

  async listHighStreets(filters: {
    search?: string;
    cityId?: string;
    boroughId?: string;
    limit?: number;
  }): Promise<CentralHighStreetOption[]> {
    const snapshot = await this.getSnapshot();
    const search = filters.search?.trim().toLowerCase();
    const limit = Math.min(
      Math.max(filters.limit ?? 200, 1),
      MAX_HIGH_STREET_OPTIONS,
    );

    const cities = new Map(snapshot.cities.map((city) => [city.id, city]));
    const boroughs = new Map(
      snapshot.boroughs.map((borough) => [borough.id, borough]),
    );

    const matches = snapshot.highStreets
      .filter((highStreet) => {
        if (filters.cityId && highStreet.cityId !== filters.cityId) return false;
        if (filters.boroughId && highStreet.boroughId !== filters.boroughId) {
          return false;
        }
        if (search) {
          const haystack = `${highStreet.name} ${highStreet.borough}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .slice(0, limit);

    const localState = await this.localHighStreetState(
      matches.map((h) => h.id),
    );
    const mallsByHighStreet = new Map<string, CentralLocalMall[]>();
    for (const mall of snapshot.localMalls) {
      if (!mall.highStreetId) continue;
      const current = mallsByHighStreet.get(mall.highStreetId) ?? [];
      current.push(mall);
      mallsByHighStreet.set(mall.highStreetId, current);
    }

    return matches.map((highStreet) =>
      this.toOption(
        highStreet,
        cities,
        boroughs,
        mallsByHighStreet.get(highStreet.id) ?? [],
        localState,
      ),
    );
  }

  async getHighStreet(id: string): Promise<CentralHighStreetOption> {
    const snapshot = await this.getSnapshot();
    const highStreet = snapshot.highStreets.find((item) => item.id === id);
    if (!highStreet) {
      throw new NotFoundException(
        'That High Street does not exist in Central Hub',
      );
    }

    const cities = new Map(snapshot.cities.map((city) => [city.id, city]));
    const boroughs = new Map(
      snapshot.boroughs.map((borough) => [borough.id, borough]),
    );
    const localState = await this.localHighStreetState([highStreet.id]);

    return this.toOption(
      highStreet,
      cities,
      boroughs,
      snapshot.localMalls.filter((mall) => mall.highStreetId === highStreet.id),
      localState,
    );
  }

  /**
   * Ensures the Central High Street exists locally so `BusinessProfile`
   * foreign keys can safely point at it. Creates only the High Street record;
   * an admin still has to create and configure its rotator.
   */
  async ensureLocalHighStreet(centralHighStreetId: string) {
    const existing = await this.prisma.highStreet.findUnique({
      where: { id: centralHighStreetId },
    });
    if (existing) return existing;

    const option = await this.getHighStreet(centralHighStreetId);
    const slug = await this.uniqueHighStreetSlug(option.name, option.id);

    return this.prisma.highStreet.create({
      data: {
        id: option.id,
        slug,
        name: option.name,
        campaignName: `Discover ${option.name}`,
        address:
          [option.name, option.boroughName, option.cityName]
            .filter(Boolean)
            .join(', ') || option.name,
        city: option.cityName ?? undefined,
        borough: option.boroughName ?? undefined,
        postcode: option.postcodes[0] ?? undefined,
        country: option.country || 'United Kingdom',
        scope: 'hyperlocal',
        status: 'draft',
        isActive: false,
      },
    });
  }

  private async localHighStreetState(
    ids: string[],
  ): Promise<Map<string, { exists: boolean; hasRotator: boolean }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.highStreet.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        rotators: {
          where: { rotatorType: 'HIGH_STREET' },
          select: { id: true },
        },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        { exists: true, hasRotator: row.rotators.length > 0 },
      ]),
    );
  }

  private toOption(
    highStreet: CentralHighStreet,
    cities: Map<string, CentralCity>,
    boroughs: Map<string, CentralBorough>,
    malls: CentralLocalMall[],
    localState: Map<string, { exists: boolean; hasRotator: boolean }>,
  ): CentralHighStreetOption {
    const city = highStreet.cityId ? cities.get(highStreet.cityId) : null;
    const boroughName =
      (highStreet.boroughId
        ? boroughs.get(highStreet.boroughId)?.name
        : null) ?? highStreet.borough;

    const sortedMalls = [...malls].sort((a, b) => {
      if (a.status === 'Active' && b.status !== 'Active') return -1;
      if (a.status !== 'Active' && b.status === 'Active') return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      ...highStreet,
      cityName: city?.name ?? null,
      country: city?.country ?? 'United Kingdom',
      boroughName,
      localMalls: sortedMalls.map((mall) => ({
        id: mall.id,
        name: mall.name,
        slug: mall.slug,
        status: mall.status,
        postcodes: mall.postcodes ?? [],
      })),
      postcodes: Array.from(
        new Set(sortedMalls.flatMap((mall) => mall.postcodes ?? [])),
      ),
      alreadyAdded: localState.get(highStreet.id)?.exists ?? false,
      hasRotator: localState.get(highStreet.id)?.hasRotator ?? false,
    };
  }

  private slugify(value: string): string {
    return value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90);
  }

  private async uniqueHighStreetSlug(
    name: string,
    centralId: string,
  ): Promise<string> {
    const base = this.slugify(name) || 'high-street';
    const suffix = centralId.slice(-6).toLowerCase();
    let candidate = `${base}-${suffix}`;
    let counter = 2;

    while (
      await this.prisma.highStreet.findUnique({
        where: { slug: candidate },
        select: { id: true },
      })
    ) {
      candidate = `${base}-${suffix}-${counter}`;
      counter += 1;
    }

    return candidate;
  }
}
