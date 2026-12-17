import axios, { AxiosInstance, AxiosError } from 'axios';
import { env } from '../../config/env';

export interface NexonCharacterIdResponse
{
  ocid: string;
}

export interface NexonGuildIdResponse
{
  ogid: string;
}

export interface NexonNoticeListItem
{
  title: string;
  url: string;
  notice_id: number;
  date: string;
}

export interface NexonNoticeListResponse
{
  notice: NexonNoticeListItem[];
}

export interface NexonNoticeDetailResponse
{
  title: string;
  url: string;
  contents: string;
  date: string;
}

export class NexonClient
{
  private readonly client: AxiosInstance;

  public constructor()
  {
    this.client = axios.create({
      baseURL: 'https://open.api.nexon.com/maplestory/v1/',
      timeout: 10000,
      headers: {
        'x-nxopen-api-key': env.nexon.apiKey,
        'Content-Type': 'application/json'
      }
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void
  {
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) =>
      {
        if (error.response)
        {
          const status = error.response.status;
          if (status === 429)
          {
            console.warn('[NexonClient] 429 Too Many Requests - Rate Limit 초과');
          }
          else if (status === 503)
          {
            console.warn('[NexonClient] 503 Service Unavailable - 넥슨 API/게임 점검 중');
          }
          else if (status === 400)
          {
            console.warn('[NexonClient] 400 Bad Request - 유효하지 않은 요청 데이터');
          }
        }
        return Promise.reject(error);
      }
    );
  }

  public async getCharacterOcid(characterName: string): Promise<string | null>
  {
    try
    {
      const response = await this.client.get<NexonCharacterIdResponse>('id', {
        params: { character_name: characterName }
      });
      return response.data.ocid;
    }
    catch (error)
    {
      console.error(`[NexonClient] 캐릭터 OCID 조회 실패 (${characterName}):`, error);
      return null;
    }
  }

  public async getGuildOgid(guildName: string, worldName = '챌린저스'): Promise<string | null>
  {
    try
    {
      const response = await this.client.get<NexonGuildIdResponse>('guild/id', {
        params: {
          guild_name: guildName,
          world_name: worldName
        }
      });
      return response.data.ogid;
    }
    catch (error)
    {
      console.error(`[NexonClient] 길드 OGID 조회 실패 (${guildName} - ${worldName}):`, error);
      return null;
    }
  }

  public async getNoticeList(): Promise<NexonNoticeListItem[]>
  {
    try
    {
      const response = await this.client.get<NexonNoticeListResponse>('notice');
      return response.data.notice ?? [];
    }
    catch (error)
    {
      console.error('[NexonClient] 공지사항 목록 조회 실패:', error);
      return [];
    }
  }

  public async getNoticeDetail(noticeId: number): Promise<NexonNoticeDetailResponse | null>
  {
    try
    {
      const response = await this.client.get<NexonNoticeDetailResponse>('notice/detail', {
        params: { notice_id: noticeId }
      });
      return response.data;
    }
    catch (error)
    {
      console.error(`[NexonClient] 공지사항 상세 조회 실패 (ID: ${noticeId}):`, error);
      return null;
    }
  }
}

export const nexonClient = new NexonClient();
