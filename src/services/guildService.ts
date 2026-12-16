import { guildRepository, GuildMemberEntity } from '../repositories/guildRepository';
import { nexonClient } from '../clients/nexon/nexonClient';

export interface RegisterMemberResult
{
  success: boolean;
  message: string;
  member?: GuildMemberEntity;
}

export class GuildService
{
  public async registerDiscordUser(
    discordUserId: string,
    characterName: string
  ): Promise<RegisterMemberResult>
  {
    // 1. 넥슨 API를 통한 캐릭터 식별자(OCID) 조회
    const ocid = await nexonClient.getCharacterOcid(characterName);
    if (!ocid)
    {
      return {
        success: false,
        message: `'${characterName}' 캐릭터를 메이플스토리에서 찾을 수 없거나 넥슨 API 점검 중입니다.`
      };
    }

    // 2. 길드원 DB 업서트
    await guildRepository.upsertMember(
      characterName,
      ocid,
      discordUserId,
      null,
      1,
      '길드원'
    );

    const savedMember = await guildRepository.findMemberByName(characterName);

    return {
      success: true,
      message: `${characterName} 캐릭터가 디스코드 계정과 성공적으로 연동되었습니다.`,
      member: savedMember ?? undefined
    };
  }
}

export const guildService = new GuildService();
