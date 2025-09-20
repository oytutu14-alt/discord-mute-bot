require("dotenv").config();
const { 
  Client, 
  GatewayIntentBits, 
  SlashCommandBuilder, 
  REST, 
  Routes 
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers
  ]
});

// 🔑 .env에서 불러오기
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const ROLE_ID = process.env.ROLE_ID;

const cooldown = new Map();
const protection = new Map();

const commands = [
  new SlashCommandBuilder()
    .setName("mute")
    .setDescription("특정 유저를 3분간 서버 음소거합니다.")
    .addUserOption(option =>
      option.setName("대상")
        .setDescription("음소거할 유저")
        .setRequired(true)
    )
].map(cmd => cmd.toJSON());

// Slash Command 등록
const rest = new REST({ version: "10" }).setToken(TOKEN);

(async () => {
  try {
    console.log("🔄 슬래시 명령어 등록 중...");
    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );
    console.log("✅ 슬래시 명령어 등록 완료!");
  } catch (err) {
    console.error(err);
  }
})();

client.once("ready", () => {
  console.log(`🤖 로그인 완료! 봇이 준비되었습니다: ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === "mute") {
    const member = interaction.options.getMember("대상");

    if (!member) {
      return interaction.reply({ content: "❌ 해당 유저를 찾을 수 없습니다.", ephemeral: true });
    }

    if (protection.get(member.id)) {
      return interaction.reply({ content: "🛡️ 이 유저는 아직 보호 시간(10분)입니다.", ephemeral: true });
    }

    const now = Date.now();
    const lastUsed = cooldown.get(interaction.user.id);
    if (lastUsed && now - lastUsed < 10 * 60 * 1000) {
      const remaining = Math.ceil((10 * 60 * 1000 - (now - lastUsed)) / 1000);
      return interaction.reply({ content: `⏳ 다시 사용하려면 ${remaining}초 남았습니다.`, ephemeral: true });
    }

    try {
      await member.voice.setMute(true, "서버 음소거 (3분)");
      interaction.reply(`🔇 ${member.user.tag} 님이 3분간 서버 음소거 되었습니다.`);

      // 3분 뒤 자동 해제
      setTimeout(async () => {
        if (member.voice.serverMute) {
          await member.voice.setMute(false, "자동 해제");
          console.log(`✅ ${member.user.tag} 님의 음소거가 자동으로 해제되었습니다.`);
        }
      }, 3 * 60 * 1000);

      // 10분 보호 시간
      protection.set(member.id, true);
      setTimeout(() => {
        protection.delete(member.id);
        console.log(`🛡️ ${member.user.tag} 보호 시간이 종료되었습니다.`);
      }, 10 * 60 * 1000);

      // 호출자 쿨타임 기록
      cooldown.set(interaction.user.id, now);

    } catch (err) {
      console.error(err);
      interaction.reply({ content: "⚠️ 음소거에 실패했습니다. 권한을 확인하세요.", ephemeral: true });
    }
  }
});

client.login(TOKEN);

