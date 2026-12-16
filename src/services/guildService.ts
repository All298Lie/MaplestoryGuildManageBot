import { guildRepository } from '../repositories/guildRepository';
import { nexonClient } from '../clients/nexon/nexonClient';

export interface SetupGuildResult
{
  success: boolean;
  message: string;
}

export class GuildService
{
  // 디스코드 서버에 메이플 길드 연동 등록
  public async setupGuild(
    discordGuildId: string,
    guildName: string,
    worldName = '챌린저스'
  ): Promise<SetupGuildResult>
  {
    // 1. 넥슨 API를 통한 길드 식별자(OGID) 조회
    const oguildId = await nexonClient.getGuildOgid(guildName, worldName);
    if (!oguildId)
    {
      return {
        success: false,
        message: `'${worldName}' 월드의 '${guildName}' 길드를 찾을 수 없거나 넥슨 API 점검 중입니다.`
      };
    }

    // 2. 디스코드 서버 설정에 길드 ID 매핑 저장
    await guildRepository.upsertDiscordGuildSetting(discordGuildId, oguildId);

    return {
      success: true,
      message: `'${worldName}' 월드의 '${guildName}' 길드가 이 디스코드 서버의 관리 대상으로 지정되었습니다.`
    };
  }
}

export const guildService = new GuildService();
