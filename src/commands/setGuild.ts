import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder
} from 'discord.js';
import { Command } from './command.interface';
import { guildService } from '../services/guildService';

export const setGuildCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('길드지정')
    .setDescription('디스코드 서버에서 관리할 메이플스토리 길드를 지정하고 길드원을 동기화합니다. (관리자 전용)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addStringOption((option) =>
      option
        .setName('길드명')
        .setDescription('관리 대상으로 등록할 메이플스토리 길드 이름')
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName('월드명')
        .setDescription('해당 길드가 위치한 월드 이름 (기본값: 챌린저스1)')
        .setRequired(false)
        .addChoices(
          { name: '챌린저스1', value: '챌린저스1' },
          { name: '챌린저스2', value: '챌린저스2' },
          { name: '챌린저스3', value: '챌린저스3' },
          { name: '챌린저스4', value: '챌린저스4' },
          { name: '스카니아', value: '스카니아' },
          { name: '루나', value: '루나' },
          { name: '엘리시움', value: '엘리시움' },
          { name: '크로아', value: '크로아' },
          { name: '오로라', value: '오로라' },
          { name: '베라', value: '베라' },
          { name: '레드', value: '레드' },
          { name: '제니스', value: '제니스' },
          { name: '이노시스', value: '이노시스' },
          { name: '유니온', value: '유니온' },
          { name: '아케인', value: '아케인' },
          { name: '노바', value: '노바' }
        )
    ),

  async execute(interaction: ChatInputCommandInteraction): Promise<void>
  {
    // 1. 관리자 전용 및 긴 외부 API/DB 작업이므로 ephemeral deferReply 호출
    await interaction.deferReply({ ephemeral: true });

    if (!interaction.guildId)
    {
      await interaction.editReply({
        content: '이 명령어는 디스코드 서버 내에서만 사용할 수 있습니다.'
      });
      return;
    }

    // 2. 관리자 권한 2차 검증
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
    {
      const noPermissionEmbed = new EmbedBuilder()
        .setTitle('⛔ 권한 부족')
        .setDescription('이 명령어를 실행하려면 서버 관리(`ManageGuild`) 권한이 필요합니다.')
        .setColor(0xE74C3C);

      await interaction.editReply({ embeds: [noPermissionEmbed] });
      return;
    }

    const guildName = interaction.options.getString('길드명', true).trim();
    const worldName = interaction.options.getString('월드명')?.trim() ?? '챌린저스1';

    // 3. 길드 등록 및 초기 길드원 동기화 서비스 호출
    const result = await guildService.setupAndSyncGuild(
      interaction.guildId,
      guildName,
      worldName
    );

    const embed = new EmbedBuilder()
      .setTimestamp()
      .setFooter({ text: '메이플스토리 길드 관리 봇 • Data based on NEXON Open API' });

    if (!result.success || !result.guildInfo)
    {
      embed
        .setTitle('⚠️ 길드 지정 실패')
        .setDescription(result.message)
        .setColor(0xE74C3C);

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // 4. 성공 시 길드 정보 및 동기화 현황 임베드 구성
    const info = result.guildInfo;
    embed
      .setTitle('🏰 길드 지정 및 초기 동기화 완료')
      .setDescription(result.message)
      .setColor(0x2ECC71)
      .addFields(
        {
          name: '길드 정보',
          value: `**${info.guildName}** (${info.worldName}) | Lv.${info.guildLevel}`,
          inline: true
        },
        {
          name: '길드 마스터',
          value: info.guildMasterName,
          inline: true
        },
        {
          name: '동기화 길드원',
          value: `**${info.syncedMemberCount}** / ${info.totalMemberCount}명 완료`,
          inline: true
        }
      );

    if (info.failedMemberCount > 0)
    {
      const failedNames = info.failedMembers.slice(0, 5).join(', ');
      const suffix = info.failedMembers.length > 5 ? ' 등' : '';
      embed.addFields({
        name: '⚠️ 동기화 누락 인원',
        value: `${info.failedMemberCount}명 (${failedNames}${suffix})\n※ 캐릭터 삭제 또는 닉네임 변경 직후일 수 있습니다.`,
        inline: false
      });
    }

    await interaction.editReply({ embeds: [embed] });
  }
};
