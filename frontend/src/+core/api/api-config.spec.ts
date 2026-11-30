import { TestBed } from '@angular/core/testing';
import type { ApiConfig } from '../model/api';
import { API_CONFIG } from './api-config';

describe('API_CONFIG', () => {
  it('provides the default API URL and bounded read retry settings without registration', () => {
    TestBed.configureTestingModule({});

    expect(TestBed.inject(API_CONFIG)).toEqual({
      baseUrl: '/api',
      readRetryCount: 1,
      readRetryDelayMs: 300,
    });
  });

  it('shares the same configuration instance within an injector', () => {
    TestBed.configureTestingModule({});

    expect(TestBed.inject(API_CONFIG)).toBe(TestBed.inject(API_CONFIG));
  });

  it('allows an application provider to replace the URL and disable read retries', () => {
    const config: ApiConfig = {
      baseUrl: 'https://api.example.com/sales',
      readRetryCount: 0,
      readRetryDelayMs: 0,
    };
    TestBed.configureTestingModule({ providers: [{ provide: API_CONFIG, useValue: config }] });

    expect(TestBed.inject(API_CONFIG)).toBe(config);
  });
});
