import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType
} from 'discord.js';
import { Command } from './command.interface';
import { guildService } from '../services/guildService';

export const setGuildManageChannelCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('길드관리채널지정')
    .setDescription('길드원 변동(가입/탈퇴/닉네임 변경) 알림을 전송할 채널을 지정하거나 해제합니다. (관리자 전용)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addChannelOption((option) =>
      option
        .setName('채널')
        .setDescription('길드원 변동 알림을 전송받을 텍스트 채널 (비워둘 시 현재 채널)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction: ChatInputCommandInteraction): Promise<void>
  {
    // 1. 관리자 전용 설정 변경이므로 비공개(ephemeral) 응답 처리
    await interaction.deferReply({ ephemeral: true });

    if (!interaction.guildId)
    {
      await interaction.editReply({
        content: '이 명령어는 디스코드 서버 내에서만 사용할 수 있습니다.'
      });
      return;
    }

    // 2. 관리자 권한 2차 방어 검증
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
    {
      const noPermissionEmbed = new EmbedBuilder()
        .setTitle('⛔ 권한 부족')
        .setDescription('이 명령어를 실행하려면 서버 관리(`ManageGuild`) 권한이 필요합니다.')
        .setColor(0xE74C3C);

      await interaction.editReply({ embeds: [noPermissionEmbed] });
      return;
    }

    // 3. 대상 채널 확인 (옵션 채널 또는 현재 채널)
    const targetChannel = interaction.options.getChannel('채널') ?? interaction.channel;
    const isTextChannel =
      targetChannel &&
      (targetChannel.type === ChannelType.GuildText ||
        targetChannel.type === ChannelType.GuildAnnouncement);

    if (!isTextChannel)
    {
      const invalidChannelEmbed = new EmbedBuilder()
        .setTitle('⚠️ 유효하지 않은 채널')
        .setDescription('메시지를 전송할 수 있는 텍스트 또는 공지 채널을 지정해 주세요.')
        .setColor(0xF39C12);

      await interaction.editReply({ embeds: [invalidChannelEmbed] });
      return;
    }

    // 4. 길드 관리 채널 토글/변경 서비스 실행
    const result = await guildService.toggleGuildManageChannel(
      interaction.guildId,
      targetChannel.id
    );

    // 5. 결과에 따른 피드백 임베드 구성
    const embed = new EmbedBuilder()
      .setTimestamp()
      .setFooter({ text: '메이플스토리 길드 관리 봇' });

    if (result.action === 'UNREGISTERED')
    {
      embed
        .setTitle('🔕 길드 관리 알림 채널 지정 해제 완료')
        .setDescription(`<#${result.channelId}> 채널의 길드원 변동(가입/탈퇴/닉변) 자동 알림이 해제되었습니다.`)
        .setColor(0xF39C12);
    }
    else if (result.action === 'CHANGED')
    {
      embed
        .setTitle('🔄 길드 관리 알림 채널 변경 완료')
        .setDescription(
          `길드원 변동 알림 전송 채널이 기존 <#${result.previousChannelId}>에서 <#${result.channelId}>(으)로 변경되었습니다.\n앞으로 길드원 변동 내역이 이 채널로 자동 전송됩니다.`
        )
        .setColor(0x00B4D8);
    }
    else
    {
      embed
        .setTitle('🛡️ 길드 관리 알림 채널 지정 완료')
        .setDescription(
          `<#${result.channelId}> 채널이 길드원 변동(가입/탈퇴/닉변) 알림 채널로 지정되었습니다.\n앞으로 매 시간 정시(매시 0분) 인원 점검 시 변동 내역이 이 채널로 자동 전송됩니다.`
        )
        .setColor(0x2ECC71);
    }

    await interaction.editReply({ embeds: [embed] });
  }
};
