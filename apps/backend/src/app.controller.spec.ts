import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('returns the service link payload', () => {
      const result = appController.getHello();
      expect(result).toEqual(
        expect.objectContaining({
          id: '1',
          url: 'https://mcom.com',
          title: 'Mcom',
        }),
      );
    });
  });
});
