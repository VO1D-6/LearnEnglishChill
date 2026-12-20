import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const CURR_DIR = path.join(PUBLIC_DIR, 'curriculum');
const TMP_DIR = path.join(ROOT, '.tmp_audio');

const PHONEME_TTS_MAP = {
  'audio/phonemes_uk/a.m4a': 'aah',
  'audio/phonemes_uk/e.m4a': 'eh',
  'audio/phonemes_uk/i.m4a': 'ih',
  'audio/phonemes_uk/o.m4a': 'aw',
  'audio/phonemes_uk/u.m4a': 'uh',
  'audio/phonemes_uk/b.m4a': 'buh',
  'audio/phonemes_uk/c.m4a': 'kuh',
  'audio/phonemes_uk/d.m4a': 'duh',
  'audio/phonemes_uk/f.m4a': 'fuh',
  'audio/phonemes_uk/g.m4a': 'guh',
  'audio/phonemes_uk/h.m4a': 'huh',
  'audio/phonemes_uk/k.m4a': 'kuh',
  'audio/phonemes_uk/l.m4a': 'luh',
  'audio/phonemes_uk/m.m4a': 'mmm',
  'audio/phonemes_uk/n.m4a': 'nnn',
  'audio/phonemes_uk/p.m4a': 'puh',
  'audio/phonemes_uk/r.m4a': 'ruh',
  'audio/phonemes_uk/s.m4a': 'sss',
  'audio/phonemes_uk/t.m4a': 'tuh',
  'audio/phonemes_uk/x.m4a': 'kss',
  'audio/phonemes_uk/sh.m4a': 'shh',
  'audio/phonemes_uk/ch.m4a': 'chuh',
  'audio/phonemes_uk/ee.m4a': 'eee'
};

const SYLLABLE_TTS_MAP = {
  'audio/syllables_uk/el.m4a': 'ell',
  'audio/syllables_uk/ih.m4a': 'ih',
  'audio/syllables_uk/funt.m4a': 'funt',
  'audio/syllables_uk/sul.m4a': 'sull',
  'audio/syllables_uk/chik.m4a': 'chick',
  'audio/syllables_uk/uhn.m4a': 'un',
  'audio/syllables_uk/krok.m4a': 'crock',
  'audio/syllables_uk/uh.m4a': 'uh',
  'audio/syllables_uk/dile.m4a': 'dile',
  'audio/syllables_uk/bahs.m4a': 'bahs',
  'audio/syllables_uk/kit.m4a': 'kit',
  'audio/syllables_uk/kray.m4a': 'cray',
  'audio/syllables_uk/don.m4a': 'don',
  'audio/syllables_uk/kee.m4a': 'key'
};

const SPECIAL_WORDS_MAP = {
  'audio/words_uk/a_word.m4a': 'a',
  'audio/words_uk/i_word.m4a': 'I',
  'audio/words_uk/nice.m4a': 'nice',
  'audio/words_uk/farm.m4a': 'farm',
  'audio/words_uk/small.m4a': 'small',
  'audio/words_uk/green.m4a': 'green',
  'audio/words_uk/yellow.m4a': 'yellow',
  'audio/words_uk/chair.m4a': 'chair',
  'audio/words_uk/big.m4a': 'big',
  'audio/words_uk/dog.m4a': 'dog',
  'audio/words_uk/egg.m4a': 'egg',
  'audio/words_uk/apple.m4a': 'apple',
  'audio/words_uk/chicken.m4a': 'chicken',
  'audio/words_uk/elephant.m4a': 'elephant',
  'audio/words_uk/crocodile.m4a': 'crocodile',
  'audio/words_uk/basketball.m4a': 'basketball',
  'audio/words_uk/pencil.m4a': 'pencil',
  'audio/words_uk/crayon.m4a': 'crayon',
  'audio/words_uk/donkey.m4a': 'donkey',
  'audio/words_uk/ball.m4a': 'ball',
  'audio/words_uk/on.m4a': 'on',
  'audio/words_uk/in.m4a': 'in',
  'audio/words_uk/under.m4a': 'under',
  'audio/words_uk/is.m4a': 'is',
  'audio/words_uk/are.m4a': 'are',
  'audio/words_uk/this.m4a': 'this',
  'audio/words_uk/there.m4a': 'there',
  'audio/words_uk/the.m4a': 'the',
  'audio/words_uk/here.m4a': 'here',
  'audio/words_uk/it.m4a': 'it',
  'audio/words_uk/my.m4a': 'my',
  'audio/words_uk/where.m4a': 'where',
  'audio/words_uk/and.m4a': 'and',
  'audio/words_uk/thank_you.m4a': 'thank you',
  'audio/words_uk/you.m4a': 'you',
  'audio/words_uk/lets.m4a': "let's"
};

const UI_VOICE_MAP = {
  'audio/sentences_uk/ui_help_me.m4a': 'Help me, please!',
  'audio/sentences_uk/ui_i_did_it.m4a': 'I did it! High five!',
  'audio/sentences_uk/ui_try_again.m4a': "Hmm, let's listen again!",
  'audio/sentences_uk/ui_chop_it.m4a': "Whoa! A long word! Let's chop it!",
  'audio/sentences_uk/ui_sleepy_bye.m4a': "I'm sleepy! See you tomorrow!",
  'audio/sentences_uk/ui_yummy_cake.m4a': 'Yummy! Thank you! I am full!'
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(CURR_DIR, file), 'utf8'));
}

function collectAudioEntries() {
  const entries = new Map();
  const add = (relPath, spokenText, isPhoneme = false) => {
    if (!relPath || !spokenText) return;
    if (!entries.has(relPath)) {
      entries.set(relPath, { relPath, spokenText, isPhoneme });
    }
  };

  for (const [k, v] of Object.entries(PHONEME_TTS_MAP)) add(k, v, true);
  for (const [k, v] of Object.entries(SYLLABLE_TTS_MAP)) add(k, v, true);
  for (const [k, v] of Object.entries(SPECIAL_WORDS_MAP)) add(k, v, false);
  for (const [k, v] of Object.entries(UI_VOICE_MAP)) add(k, v, false);

  const phonics = readJson('phonics_stages.json');
  for (const lvl of phonics.levels) {
    for (const ch of lvl.letterChallenges ?? []) {
      add(ch.audioWord, ch.wordHint, false);
      add(ch.audioSound, PHONEME_TTS_MAP[ch.audioSound] ?? ch.letter, true);
    }
    for (const w of lvl.craftWords ?? []) {
      add(w.audioWord, w.text, false);
      for (const p of [...w.phonemes, ...w.distractors]) {
        add(p.audio, PHONEME_TTS_MAP[p.audio] ?? p.grapheme, true);
      }
    }
    for (const sw of lvl.syllableWords ?? []) {
      add(sw.audioWord, sw.text, false);
      for (const s of sw.syllables) {
        add(s.audio, SYLLABLE_TTS_MAP[s.audio] ?? s.text, true);
      }
    }
  }

  const sightWords = readJson('sight_words.json');
  for (const sw of sightWords) {
    add(sw.audio, SPECIAL_WORDS_MAP[sw.audio] ?? sw.text, false);
  }

  const dailyPhrases = readJson('daily_phrases.json');
  for (const dp of dailyPhrases) {
    add(dp.promptAudio, dp.promptText, false);
    for (const r of dp.replyOptions) {
      add(r.audio, r.text, false);
    }
  }

  const islands = readJson('islands.json');
  for (const isl of islands) {
    for (const pw of isl.previewWords ?? []) {
      add(pw.audio, pw.text, false);
    }
    for (const w of isl.craftWords ?? []) {
      add(w.audioWord, w.text, false);
      for (const p of [...w.phonemes, ...w.distractors]) {
        add(p.audio, PHONEME_TTS_MAP[p.audio] ?? p.grapheme, true);
      }
    }
    for (const sw of isl.syllableWords ?? []) {
      add(sw.audioWord, sw.text, false);
      for (const s of sw.syllables) {
        add(s.audio, SYLLABLE_TTS_MAP[s.audio] ?? s.text, true);
      }
    }
    for (const bs of isl.bridgeSentences ?? []) {
      add(bs.audioSentence, bs.fullText, false);
      for (const c of bs.chunks) {
        if (c.audio) add(c.audio, SPECIAL_WORDS_MAP[c.audio] ?? c.text.replace(/[.,!?]/g, ''), false);
      }
      for (const dc of bs.distractorChunks) {
        if (dc.audio) add(dc.audio, SPECIAL_WORDS_MAP[dc.audio] ?? dc.text, false);
      }
    }
    for (const st of isl.stories ?? []) {
      for (const pg of st.pages) {
        add(pg.audio, pg.text, false);
        add(pg.interactiveAudio, pg.interactiveProp, false);
        for (const tk of pg.tokens) {
          if (tk.audio) add(tk.audio, SPECIAL_WORDS_MAP[tk.audio] ?? tk.text.replace(/[.,!?]/g, ''), false);
        }
      }
    }
  }

  return [...entries.values()];
}

function testEdgeTtsAvailable() {
  try {
    fs.mkdirSync(TMP_DIR, { recursive: true });
    const probeFile = path.join(TMP_DIR, '_probe.mp3');
    execFileSync(
      'uvx',
      ['--from', 'edge-tts', 'edge-tts', '--voice', 'en-GB-MaisieNeural', '--text', 'hello', '--write-media', probeFile],
      { stdio: 'ignore', timeout: 25000 }
    );
    const ok = fs.existsSync(probeFile) && fs.statSync(probeFile).size > 500;
    if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    return ok;
  } catch {
    return false;
  }
}

function synthesizeWithEdgeTts(text, rawPath, isPhoneme) {
  const rate = isPhoneme ? '-15%' : '-8%';
  execFileSync(
    'uvx',
    [
      '--from',
      'edge-tts',
      'edge-tts',
      '--voice',
      'en-GB-MaisieNeural',
      '--rate',
      rate,
      '--text',
      text,
      '--write-media',
      rawPath
    ],
    { stdio: 'ignore', timeout: 20000 }
  );
}

function synthesizeWithSay(text, rawPath, isPhoneme) {
  const rate = isPhoneme ? '145' : '165';
  execFileSync('say', ['-v', 'Daniel', '-r', rate, '-o', rawPath, text], {
    stdio: 'ignore',
    timeout: 15000
  });
}

function transcodeToM4a(inputPath, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-af',
      'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11',
      '-ar',
      '24000',
      '-ac',
      '1',
      '-c:a',
      'aac',
      '-b:a',
      '48k',
      '-movflags',
      '+faststart',
      outPath
    ],
    { stdio: 'ignore', timeout: 20000 }
  );
}

function main() {
  const entries = collectAudioEntries();
  console.log(`Found ${entries.length} curriculum audio assets.`);
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const useEdge = process.env.USE_SAY_ONLY !== '1' && testEdgeTtsAvailable();
  console.log(`TTS engine selected: ${useEdge ? 'edge-tts (en-GB-MaisieNeural)' : 'macOS say (en-GB Daniel)'}`);

  let generated = 0;
  let skipped = 0;
  let edgeFailedCount = 0;
  let forceSay = !useEdge;

  for (const item of entries) {
    const outPath = path.join(PUBLIC_DIR, item.relPath);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) {
      skipped++;
      continue;
    }

    const baseName = item.relPath.replace(/[^a-zA-Z0-9]/g, '_');
    const rawMp3 = path.join(TMP_DIR, `${baseName}.mp3`);
    const rawAiff = path.join(TMP_DIR, `${baseName}.aiff`);

    try {
      if (!forceSay) {
        try {
          synthesizeWithEdgeTts(item.spokenText, rawMp3, item.isPhoneme);
          transcodeToM4a(rawMp3, outPath);
          generated++;
          continue;
        } catch {
          edgeFailedCount++;
          if (edgeFailedCount >= 3) {
            console.log('edge-tts unstable, switching remaining items to offline macOS Daniel UK voice...');
            forceSay = true;
          }
        }
      }
      synthesizeWithSay(item.spokenText, rawAiff, item.isPhoneme);
      transcodeToM4a(rawAiff, outPath);
      generated++;
    } catch (err) {
      console.error(`Failed generating ${item.relPath}:`, err?.message ?? err);
      throw err;
    }
  }

  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log(`Done! Generated: ${generated}, Skipped existing: ${skipped}, Total: ${entries.length}`);
}

main();
