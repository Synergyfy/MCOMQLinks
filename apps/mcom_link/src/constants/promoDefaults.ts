export interface PromoSettings {
  promoActive: boolean;
  promoStartDate: string;
  promoEndDate: string;
  promoCTALink: string;
  homepagePromoTitle: string;
  homepagePromoDesc: string;
  homepagePromoCTAText: string;
  showPromoTitle: boolean;
  showPromoDesc: boolean;
  showPromoCTA: boolean;
  adminHtmlEmbed: string;
  animationStyle: 'none' | 'bounce' | 'pulse' | 'flash';
}

export const defaultPromoSettings: PromoSettings = {
  promoActive: false,
  promoStartDate: '',
  promoEndDate: '',
  promoCTALink: '/pricing/promo',
  homepagePromoTitle: 'Limited Time Offer 🚀',
  homepagePromoDesc:
    'Get our premium plans at a massive discount for a limited time!',
  homepagePromoCTAText: 'Get Started Now',
  showPromoTitle: true,
  showPromoDesc: true,
  showPromoCTA: true,
  adminHtmlEmbed: '',
  animationStyle: 'none',
};
