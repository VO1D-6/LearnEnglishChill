import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TMP_DIR = path.join(ROOT, '.tmp_video');
const OUT_DIR = path.join(ROOT, 'docs', 'demos');
const OUT_MP4 = path.join(OUT_DIR, 'blocky-phonics-gameplay-guide.mp4');
const DEVICE = '192.168.127.186:5555';

const CHAPTERS = [
  {
    id: '01_home',
    chapterTitle: '01 · 3D 像素浮空大本营 & 日常口语',
    narration:
      '欢迎来到积木拼读群岛！这是专为二年级孩子设计的我的世界像素风英语学习游戏。在3D浮空大本营里，可以轻划旋转小岛、和恐龙伙伴 Brix 玩生活日常英语对话，点一下蛋糕喂饱它，每天轻松开启十到十五分钟的快乐冒险。',
    subtitleLines: [
      '欢迎来到积木拼读群岛！专为二年级孩子设计的像素风英语游戏',
      '轻划旋转 3D 小岛，和恐龙伙伴 Brix 玩生活日常英语对话'
    ]
  },
  {
    id: '02_phonics',
    chapterTitle: '02 · 玩法一：3D 自然拼读工作台',
    narration:
      '第一关是自然拼读工作台。紫水晶方块代表二合辅音，橙色代表元音，蓝色代表辅音。把方块拖进或点进石槽，咔哒一声就能拼出单词 sheep，再点下方彩虹条滑音连读，彻底告别死记硬背。',
    subtitleLines: [
      '紫水晶=二合辅音 · 橙色=元音 · 蓝色=辅音，颜色就是拼读规律',
      '拖动或轻点方块落入石槽拼出 sheep，再点击彩虹条滑音连读'
    ]
  },
  {
    id: '03_chopper',
    chapterTitle: '03 · 玩法二：长词切方块 & 彩虹魔药瓶',
    narration:
      '看到长单词不敢读怎么办？在长词切方块关，只要点一下或划一刀，就能把长词咔嚓拆成彩色小音节逐块跟读；右侧还有零挫败的彩虹魔药瓶，大声读出单词就能充满能量，也可以随时切换安静模式。',
    subtitleLines: [
      '点击或轻划一刀，把长单词咔嚓拆成彩色小音节逐块跟读',
      '右侧彩虹魔药瓶零挫败鼓励开口充能，也可一键切安静模式'
    ]
  },
  {
    id: '04_bridge',
    chapterTitle: '04 · 玩法三：金色视觉词造句过桥',
    narration:
      '认识单词却读不懂句子？我们把高频视觉词做成闪光金方块！把正确的金方块搭到像素小河的木桥上，小恐龙 Brix 就会踩着每一块积木蹦跳着过河开宝箱，在画面里自然读懂 Power Up 1 的核心句型。',
    subtitleLines: [
      '把高频视觉词做成闪光金方块，搭在木桥上连接完整句子',
      '拼好木桥，小恐龙 Brix 就能蹦跳过河开宝箱，看图秒懂句型！'
    ]
  },
  {
    id: '05_story',
    chapterTitle: '05 · 玩法四：3D 像素短故事剧场',
    narration:
      '每座主题岛的压轴环节都是互动 3D 英文短故事。孩子可以点读每一个带颜色提示的单词方块，还能点击画面里的方块小动物触发彩蛋，亲身体验自己读懂一整篇英文故事的成就感。',
    subtitleLines: [
      '压轴 3D 英文短故事：每个单词带色码提示，点一下就读英音',
      '点击画面角色触发惊喜彩蛋，零压力自己读懂整篇英文故事！'
    ]
  },
  {
    id: '06_map_parent',
    chapterTitle: '06 · 群岛海图 & 贴心本地家长角',
    narration:
      '点开群岛海图，自然拼读阶梯和 Power Up 1 九大主题岛一目了然。左上角家长角带防误触加法锁，可以置顶本周课外班单元、查看卡壳词、领取亲子日常口语，还能设定护眼时长，到点小恐龙就会乖乖睡觉哦！',
    subtitleLines: [
      '群岛海图：自然拼读 4 阶 + Power Up 1 九大主题岛随时切换',
      '防误触家长角：置顶本周单元 · 卡壳词晴雨表 · 护眼晚安定时'
    ]
  }
];

function adb(args, opts = {}) {
  return execFileSync('adb', ['-s', DEVICE, ...args], {
    stdio: opts.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    timeout: opts.timeout ?? 30000
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function probeDuration(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  return parseFloat(out);
}

function generateNarrations() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const results = [];
  for (const ch of CHAPTERS) {
    const aiff = path.join(TMP_DIR, `${ch.id}_voice.aiff`);
    const wav = path.join(TMP_DIR, `${ch.id}_voice.wav`);
    execFileSync('say', ['-v', 'Tingting', '-r', '192', '-o', aiff, ch.narration], { stdio: 'inherit' });
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        aiff,
        '-af',
        'silenceremove=start_periods=1:start_duration=0.03:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=10,apad=pad_dur=0.45',
        '-ar',
        '44100',
        '-ac',
        '1',
        wav
      ],
      { stdio: 'ignore' }
    );
    const dur = probeDuration(wav);
    console.log(`Narration ${ch.id}: ${dur.toFixed(2)}s`);
    results.push({ ...ch, voiceWav: wav, duration: dur });
  }
  return results;
}

/**
 * Generates a gentle, chill marimba/music-box stereo WAV bed via pure Node PCM synthesis (zero network needed).
 */
function generateChillBgmWav(totalDurationSec, outPath) {
  const sampleRate = 44100;
  const totalSamples = Math.ceil((totalDurationSec + 2) * sampleRate);
  const pcm = new Int16Array(totalSamples);

  // Cozy C major pentatonic arpeggio notes (Hz)
  const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0, 440.0, 523.25, 659.25, 587.33];
  const notePeriod = 0.52;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.floor(t / notePeriod);
    const localT = t - noteIdx * notePeriod;
    const freq = melody[noteIdx % melody.length];
    const bassFreq = noteIdx % 8 < 4 ? 130.81 : 174.61; // C3 / F3 gentle pad

    const env = Math.exp(-localT * 5.2) * Math.min(1, localT / 0.015);
    const noteSample = Math.sin(2 * Math.PI * freq * t) * env * 0.42;
    const padSample = Math.sin(2 * Math.PI * bassFreq * t) * 0.16;

    // Fade in first 1s, fade out last 2s
    const fadeIn = Math.min(1, t / 1.0);
    const fadeOut = Math.min(1, Math.max(0, (totalDurationSec + 1 - t) / 2.0));
    const val = (noteSample + padSample) * fadeIn * fadeOut * 0.12;
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(val * 32767)));
  }

  const header = Buffer.alloc(44);
  const dataBytes = pcm.length * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);

  fs.writeFileSync(outPath, Buffer.concat([header, Buffer.from(pcm.buffer)]));
}

async function recordClipOnDevice(clipId, durationSec, actionRunner) {
  const remotePath = `/sdcard/bp_clip_${clipId}.mp4`;
  const localRaw = path.join(TMP_DIR, `${clipId}_raw.mp4`);
  const recordLimit = Math.min(180, Math.ceil(durationSec + 1.5));

  console.log(`Recording ${clipId} (${recordLimit}s) on ${DEVICE}...`);
  const recProc = spawn(
    'adb',
    ['-s', DEVICE, 'shell', 'screenrecord', '--size', '1920x1080', '--bit-rate', '7000000', '--time-limit', String(recordLimit), remotePath],
    { stdio: 'ignore' }
  );

  await sleep(600);
  await actionRunner();

  await new Promise((resolve) => {
    recProc.on('close', () => resolve());
    setTimeout(resolve, (recordLimit + 3) * 1000);
  });

  await sleep(400);
  adb(['pull', remotePath, localRaw]);
  adb(['shell', 'rm', '-f', remotePath]);
  return localRaw;
}

async function captureAllDeviceClips(chapters) {
  // Cold start app cleanly on Home
  adb(['shell', 'am', 'start', '-S', '-W', '-n', 'com.learnenglishchill.blockyphonics/.MainActivity']);
  await sleep(3200);

  const rawClips = {};

  // Clip 01: Home Baseplate orbit + everyday English cake interaction
  rawClips['01_home'] = await recordClipOnDevice('01_home', chapters[0].duration, async () => {
    await sleep(1000);
    adb(['shell', 'input', 'swipe', '1000', '980', '1420', '980', '950']);
    await sleep(600);
    adb(['shell', 'input', 'swipe', '1420', '980', '1000', '980', '950']);
    await sleep(700);
    adb(['shell', 'input', 'tap', '220', '300']); // Wash your hands first!
    await sleep(2200);
    adb(['shell', 'input', 'tap', '175', '228']); // Here you are! (Brix eats cake)
    await sleep(2500);
    adb(['shell', 'input', 'tap', '1520', '980']); // Tap duck
  });

  // Clip 02: Phonics Crafting Workbench (Unit 3 sheep)
  adb(['shell', 'input', 'tap', '2415', '770']); // Tap GO!
  await sleep(1800);
  rawClips['02_phonics'] = await recordClipOnDevice('02_phonics', chapters[1].duration, async () => {
    await sleep(1500);
    adb(['shell', 'input', 'tap', '1695', '980']); // Tap 'sh' -> Slot 1
    await sleep(2200);
    adb(['shell', 'input', 'tap', '1095', '980']); // Tap 'ee' -> Slot 2
    await sleep(2200);
    adb(['shell', 'input', 'tap', '1395', '980']); // Tap 'p' -> Slot 3
    await sleep(2200);
    adb(['shell', 'input', 'tap', '620', '1365']); // Tap rainbow blend button
  });

  // Clip 03: Syllable Chopper + Rainbow Potion Voice Charge
  adb(['shell', 'input', 'tap', '100', '70']); // Back to Home
  await sleep(1200);
  adb(['shell', 'input', 'tap', '1990', '865']); // Tap 切长词
  await sleep(1800);
  rawClips['03_chopper'] = await recordClipOnDevice('03_chopper', chapters[2].duration, async () => {
    await sleep(1600);
    adb(['shell', 'input', 'tap', '300', '1365']); // Chop chicken -> chick | en
    await sleep(2000);
    adb(['shell', 'input', 'tap', '115', '1365']); // Tap chick syllable
    await sleep(1600);
    adb(['shell', 'input', 'tap', '265', '1365']); // Tap en syllable
    await sleep(1600);
    adb(['shell', 'input', 'tap', '2445', '515']); // Toggle quiet mode on potion card
    await sleep(900);
    adb(['shell', 'input', 'tap', '2300', '660']); // Tap potion bottle 1
    await sleep(650);
    adb(['shell', 'input', 'tap', '2300', '660']); // Tap potion bottle 2
    await sleep(650);
    adb(['shell', 'input', 'tap', '2300', '660']); // Tap potion bottle 3 (100% charged!)
  });

  // Clip 04: Sight Word Sentence Bridge (This is a nice sheep.)
  adb(['shell', 'input', 'tap', '100', '70']); // Back to Home
  await sleep(1200);
  adb(['shell', 'input', 'tap', '2175', '865']); // Tap 造句桥
  await sleep(1800);
  rawClips['04_bridge'] = await recordClipOnDevice('04_bridge', chapters[3].duration, async () => {
    await sleep(1800);
    adb(['shell', 'input', 'tap', '1390', '995']); // Tap 'This' gold block -> Slot 1
    await sleep(2200);
    adb(['shell', 'input', 'tap', '1030', '995']); // Tap 'is' gold block -> Slot 2 -> Brix crosses bridge!
    await sleep(3200);
  });

  // Clip 05: 3D Story Theater (Brix on the Farm)
  adb(['shell', 'input', 'tap', '100', '70']); // Back to Home
  await sleep(1200);
  adb(['shell', 'input', 'tap', '2360', '865']); // Tap 3D故事
  await sleep(1800);
  rawClips['05_story'] = await recordClipOnDevice('05_story', chapters[4].duration, async () => {
    await sleep(1400);
    adb(['shell', 'input', 'tap', '2360', '70']); // Interactive 3D prop reaction
    await sleep(1800);
    adb(['shell', 'input', 'tap', '510', '1255']); // Tap 'farm.' token
    await sleep(1800);
    adb(['shell', 'input', 'tap', '2415', '1355']); // Next page -> cow & sheep
    await sleep(1800);
    adb(['shell', 'input', 'tap', '850', '1255']); // Tap token on page 2
  });

  // Clip 06: Islands Map & Parent Corner
  adb(['shell', 'input', 'tap', '100', '70']); // Back to Home
  await sleep(1200);
  rawClips['06_map_parent'] = await recordClipOnDevice('06_map_parent', chapters[5].duration, async () => {
    await sleep(900);
    adb(['shell', 'input', 'tap', '150', '1370']); // Open Islands Map
    await sleep(2600);
    adb(['shell', 'input', 'tap', '1680', '290']); // Switch to Power Up 1 Islands tab
    await sleep(2800);
    adb(['shell', 'input', 'tap', '1915', '195']); // Close Map
    await sleep(1000);
    adb(['shell', 'input', 'tap', '100', '70']); // Open Parent Corner math lock
  });

  return rawClips;
}

function formatAssTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function writeAssSubtitles(chaptersWithTiming, assPath) {
  const header = `[Script Info]
Title: Blocky Phonics Gameplay Guide
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: ChapterTag,Hiragino Sans GB,34,&H0066D1FF,&H000000FF,&H0014243A,&H9014243A,1,0,0,0,100,100,0,0,3,10,0,8,40,40,26,1
Style: SubBottom,Hiragino Sans GB,42,&H00FFFFFF,&H000000FF,&H001E283A,&H80000000,1,0,0,0,100,100,0,0,1,3.5,1.5,2,60,60,42,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines = [];
  let cursor = 0;
  for (const ch of chaptersWithTiming) {
    const start = cursor;
    const end = cursor + ch.duration;
    lines.push(
      `Dialogue: 1,${formatAssTime(start + 0.05)},${formatAssTime(end - 0.05)},ChapterTag,,0,0,0,,${ch.chapterTitle}`
    );

    const mid = start + ch.duration * 0.5;
    lines.push(
      `Dialogue: 0,${formatAssTime(start + 0.1)},${formatAssTime(mid - 0.05)},SubBottom,,0,0,0,,${ch.subtitleLines[0]}`
    );
    lines.push(
      `Dialogue: 0,${formatAssTime(mid)},${formatAssTime(end - 0.08)},SubBottom,,0,0,0,,${ch.subtitleLines[1]}`
    );
    cursor = end;
  }

  fs.writeFileSync(assPath, header + lines.join('\n') + '\n', 'utf8');
}

function normalizeAndAssemble(chapters, rawClips) {
  const segFiles = [];

  for (const ch of chapters) {
    const rawVideo = rawClips[ch.id];
    const segOut = path.join(TMP_DIR, `${ch.id}_seg.mp4`);
    const rawDur = probeDuration(rawVideo);
    const padSec = Math.max(0, ch.duration - rawDur + 0.25);

    const vf = padSec > 0.05
      ? `scale=1920:1080:flags=lanczos,fps=30,tpad=stop_mode=clone:stop_duration=${padSec.toFixed(2)},trim=0:${ch.duration.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p`
      : `scale=1920:1080:flags=lanczos,fps=30,trim=0:${ch.duration.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p`;

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        rawVideo,
        '-i',
        ch.voiceWav,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-vf',
        vf,
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '20',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        segOut
      ],
      { stdio: 'inherit' }
    );
    segFiles.push(segOut);
  }

  const concatList = path.join(TMP_DIR, 'concat.txt');
  fs.writeFileSync(concatList, segFiles.map((f) => `file '${f}'`).join('\n') + '\n', 'utf8');

  const mergedNoSub = path.join(TMP_DIR, 'merged_nosub.mp4');
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', mergedNoSub],
    { stdio: 'inherit' }
  );

  const totalDur = probeDuration(mergedNoSub);
  const bgmWav = path.join(TMP_DIR, 'bgm_chill.wav');
  generateChillBgmWav(totalDur, bgmWav);

  const assPath = path.join(TMP_DIR, 'guide.ass');
  writeAssSubtitles(chapters, assPath);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      mergedNoSub,
      '-i',
      bgmWav,
      '-filter_complex',
      `[0:v]ass='${escapedAss}'[vout];[0:a]volume=1.0[va];[1:a]volume=0.85[ba];[va][ba]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      OUT_MP4
    ],
    { stdio: 'inherit' }
  );
}

async function main() {
  const chapters = generateNarrations();
  const rawClips = await captureAllDeviceClips(chapters);
  normalizeAndAssemble(chapters, rawClips);
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log(`Video guide exported cleanly to: ${OUT_MP4}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
