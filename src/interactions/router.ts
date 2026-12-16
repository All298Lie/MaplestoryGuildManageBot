import { Interaction } from 'discord.js';

export async function handleInteraction(interaction: Interaction): Promise<void>
{
  if (interaction.isButton())
  {
    console.log(`[Interaction] 버튼 클릭 감지: ${interaction.customId} (User: ${interaction.user.tag})`);
    // 향후 버튼 인터랙션 핸들러 라우팅
    return;
  }

  if (interaction.isStringSelectMenu())
  {
    console.log(`[Interaction] 셀렉트 메뉴 감지: ${interaction.customId} (Values: ${interaction.values.join(', ')})`);
    // 향후 셀렉트 메뉴 핸들러 라우팅
    return;
  }

  if (interaction.isModalSubmit())
  {
    console.log(`[Interaction] 모달 제출 감지: ${interaction.customId}`);
    // 향후 모달 제출 핸들러 라우팅
    return;
  }
}
