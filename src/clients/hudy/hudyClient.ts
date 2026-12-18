import axios, { AxiosInstance } from 'axios';
import { env } from '../../config/env';

export interface HudyHolidayItem
{
  id?: number;
  name: string;
  date: string;
  year?: number;
  month?: number;
  day?: number;
  day_of_week?: string;
}

export interface HudyHolidayResponse
{
  result: boolean;
  data: HudyHolidayItem[];
}

export class HudyClient
{
  private readonly client: AxiosInstance;

  public constructor()
  {
    this.client = axios.create({
      baseURL: 'https://api.hudy.co.kr/v2/',
      timeout: 10000,
      headers: {
        'x-api-key': env.hudy.apiKey,
        'Content-Type': 'application/json'
      }
    });
  }

  // 특정 연도의 대한민국 공휴일 목록 조회 (연 1회 호출용)
  public async getHolidays(year: number): Promise<HudyHolidayItem[]>
  {
    if (!env.hudy.apiKey)
    {
      console.warn('[HudyClient] HUDY_API_KEY가 설정되지 않아 로컬 기본 공휴일 폴백을 사용합니다.');
      return this.getLocalFallbackHolidays(year);
    }

    try
    {
      const response = await this.client.get<HudyHolidayResponse>('holidays', {
        params: { year }
      });

      if (response.data.result && Array.isArray(response.data.data))
      {
        return response.data.data;
      }

      console.warn('[HudyClient] Hudy API 응답 result가 false이거나 데이터 형식이 맞지 않아 로컬 폴백을 적용합니다.');
      return this.getLocalFallbackHolidays(year);
    }
    catch (error)
    {
      console.error(`[HudyClient] ${year}년도 공휴일 조회 실패:`, error);
      return this.getLocalFallbackHolidays(year);
    }
  }

  // 2차 안전 폴백: API 장애 시 고정 양력 법정 공휴일 목록 제공
  private getLocalFallbackHolidays(year: number): HudyHolidayItem[]
  {
    const fixedHolidays = [
      { monthDay: '01-01', name: '신정' },
      { monthDay: '03-01', name: '삼일절' },
      { monthDay: '05-05', name: '어린이날' },
      { monthDay: '06-06', name: '현충일' },
      { monthDay: '08-15', name: '광복절' },
      { monthDay: '10-03', name: '개천절' },
      { monthDay: '10-09', name: '한글날' },
      { monthDay: '12-25', name: '성탄절' }
    ];

    return fixedHolidays.map((h) => ({
      name: h.name,
      date: `${year}-${h.monthDay}`
    }));
  }
}

export const hudyClient = new HudyClient();
