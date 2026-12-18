import axios, { AxiosInstance, AxiosError } from 'axios';
import { env } from '../../config/env';
import { NexonLogger } from './nexonLogger';

export interface NexonCharacterIdResponse
{
  ocid: string;
}

export interface NexonGuildIdResponse
{
  oguild_id?: string;
  ogid?: string;
}

export interface NexonGuildNoblesseSkill
{
  skill_name: string;
  skill_description: string;
  skill_level: number;
  skill_effect: string;
  skill_icon: string;
}

export interface NexonGuildBasicResponse
{
  date: string | null;
  world_name: string;
  guild_name: string;
  guild_level: number;
  guild_fame: number;
  guild_point: number;
  guild_master_name: string;
  guild_member_count: number;
  guild_member: string[];
  guild_noblesse_skill?: NexonGuildNoblesseSkill[];
}

export interface NexonCharacterBasicResponse
{
  date: string | null;
  character_name: string;
  world_name: string;
  character_gender: string;
  character_class: string;
  character_class_level: string;
  character_level: number;
  character_exp: number;
  character_exp_rate: string;
  character_guild_name: string | null;
  character_image: string;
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

export interface NexonEventListItem
{
  title: string;
  url: string;
  thumbnail_url?: string;
  notice_id: number;
  date: string;
  date_event_start?: string;
  date_event_end?: string;
}

export interface NexonEventListResponse
{
  event_notice?: NexonEventListItem[];
  notice_event?: NexonEventListItem[];
  notice?: NexonEventListItem[];
}

export interface NexonEventDetailResponse
{
  title: string;
  url: string;
  contents: string;
  date: string;
  date_event_start?: string;
  date_event_end?: string;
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

        // 파일에 에러 로그 비동기 기록 (logs/nexon-error-YYYY-MM-DD.log)
        NexonLogger.logError(error).catch((logErr) =>
        {
          console.error('[NexonClient] 에러 로깅 실패:', logErr);
        });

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

  public async getGuildOgid(guildName: string, worldName = '챌린저스1'): Promise<string | null>
  {
    try
    {
      const response = await this.client.get<NexonGuildIdResponse>('guild/id', {
        params: {
          guild_name: guildName,
          world_name: worldName
        }
      });
      return response.data.oguild_id ?? response.data.ogid ?? null;
    }
    catch (error)
    {
      console.error(`[NexonClient] 길드 OGID 조회 실패 (${guildName} - ${worldName}):`, error);
      return null;
    }
  }

  public async getGuildBasic(oguildId: string, date?: string): Promise<NexonGuildBasicResponse | null>
  {
    try
    {
      const response = await this.client.get<NexonGuildBasicResponse>('guild/basic', {
        params: {
          oguild_id: oguildId,
          ...(date ? { date } : {})
        }
      });
      return response.data;
    }
    catch (error)
    {
      console.error(`[NexonClient] 길드 기본 정보 조회 실패 (OGID: ${oguildId}):`, error);
      return null;
    }
  }

  public async getCharacterBasic(ocid: string, date?: string): Promise<NexonCharacterBasicResponse | null>
  {
    try
    {
      const response = await this.client.get<NexonCharacterBasicResponse>('character/basic', {
        params: {
          ocid: ocid,
          ...(date ? { date } : {})
        }
      });
      return response.data;
    }
    catch (error)
    {
      console.error(`[NexonClient] 캐릭터 기본 정보 조회 실패 (OCID: ${ocid}):`, error);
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

  // 메이플 진행 중인 이벤트 공지 목록 조회 (/notice-event)
  public async getEventList(): Promise<NexonEventListItem[]>
  {
    try
    {
      const response = await this.client.get<NexonEventListResponse>('notice-event');
      return response.data.event_notice ?? response.data.notice_event ?? response.data.notice ?? [];
    }
    catch (error)
    {
      console.error('[NexonClient] 이벤트 공지 목록 조회 실패:', error);
      return [];
    }
  }

  // 메이플 이벤트 공지 상세 조회 (/notice-event/detail)
  public async getEventDetail(noticeId: number): Promise<NexonEventDetailResponse | null>
  {
    try
    {
      const response = await this.client.get<NexonEventDetailResponse>('notice-event/detail', {
        params: { notice_id: noticeId }
      });
      return response.data;
    }
    catch (error)
    {
      console.error(`[NexonClient] 이벤트 상세 조회 실패 (ID: ${noticeId}):`, error);
      return null;
    }
  }
}

export const nexonClient = new NexonClient();
