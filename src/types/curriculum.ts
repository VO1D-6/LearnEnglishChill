export type BlockColorRole =
  | 'consonant'
  | 'vowel'
  | 'digraph'
  | 'sight'
  | 'syllable_green'
  | 'syllable_gold'
  | 'syllable_blue'
  | 'syllable_purple'
  | 'wood';

export interface PhonemeBlockDef {
  id: string;
  grapheme: string;
  colorRole: 'consonant' | 'vowel' | 'digraph';
  audio: string;
}

export interface PhonicsWordItem {
  wordId: string;
  text: string;
  ipaUk: string;
  meaningZh: string;
  stage: number;
  audioWord: string;
  voxelPrefab: string;
  phonemes: PhonemeBlockDef[];
  distractors: PhonemeBlockDef[];
}

export interface LetterSoundChallenge {
  id: string;
  letter: string;
  soundLabel: string;
  audioSound: string;
  wordHint: string;
  audioWord: string;
  distractors: { letter: string; audioSound: string }[];
  colorRole: 'consonant' | 'vowel';
}

export interface SyllableBlockDef {
  text: string;
  colorRole: 'syllable_green' | 'syllable_gold' | 'syllable_blue' | 'syllable_purple';
  audio: string;
}

export interface SyllableWordItem {
  wordId: string;
  text: string;
  ipaUk: string;
  meaningZh: string;
  islandId?: string;
  audioWord: string;
  voxelPrefab: string;
  syllables: SyllableBlockDef[];
}

export interface PhonicsLevel {
  levelId: string;
  stage: number;
  title: string;
  subtitle: string;
  mode: 'LETTER_SOUND' | 'PHONICS_CRAFT' | 'SYLLABLE_CHOP';
  letterChallenges?: LetterSoundChallenge[];
  craftWords?: PhonicsWordItem[];
  syllableWords?: SyllableWordItem[];
}

export interface PhonicsCurriculum {
  stages: {
    stage: number;
    title: string;
    titleZh: string;
    descriptionZh: string;
  }[];
  levels: PhonicsLevel[];
}

export interface SightWordItem {
  wordId: string;
  text: string;
  group: string;
  meaningZh: string;
  audio: string;
}

export interface BridgeChunkDef {
  text: string;
  isSightWord: boolean;
  blankSlot: boolean;
  colorRole: BlockColorRole;
  audio?: string;
}

export type BridgeDioramaType =
  | 'dog_on_desk'
  | 'bag_under_chair'
  | 'crayon_in_case'
  | 'sheep_on_farm'
  | 'duck_in_box'
  | 'big_elephant'
  | 'three_monkeys'
  | 'like_ice_cream';

export interface SentenceBridgeItem {
  sentenceId: string;
  islandId: string;
  fullText: string;
  meaningZh: string;
  audioSentence: string;
  sceneDiorama: BridgeDioramaType;
  chunks: BridgeChunkDef[];
  distractorChunks: { text: string; audio?: string }[];
}

export type BuddyActionType =
  | 'EAT_CAKE'
  | 'WASH_BUBBLES'
  | 'WAVE'
  | 'JUMP_JOY'
  | 'HIGH_FIVE'
  | 'SLEEP_YAWN';

export interface DailyPhraseReply {
  text: string;
  meaningZh: string;
  audio: string;
  buddyAction: BuddyActionType;
}

export interface DailyPhraseItem {
  phraseId: string;
  category: 'EMOTIONS' | 'POLITE' | 'HOME_ROUTINE' | 'PLAY_HELP' | 'WEATHER';
  islandId?: string;
  triggerContext: string;
  promptText: string;
  promptZh: string;
  promptAudio: string;
  replyOptions: DailyPhraseReply[];
  parentTipZh: string;
}

export interface StoryWordToken {
  text: string;
  highlightRole?: BlockColorRole;
  audio?: string;
  splitHint?: string;
}

export interface StoryPage {
  pageNumber: number;
  text: string;
  meaningZh: string;
  audio: string;
  sceneTag: string;
  interactiveProp: string;
  interactiveAudio: string;
  interactiveReactionText: string;
  tokens: StoryWordToken[];
}

export interface StoryItem {
  storyId: string;
  islandId: string;
  title: string;
  subtitleZh: string;
  pages: StoryPage[];
}

export interface IslandDefinition {
  islandId: string;
  unitNumber: number;
  title: string;
  titleZh: string;
  themeColor: string;
  iconType: string;
  isPlayableMvp: boolean;
  previewWords: { text: string; meaningZh: string; audio: string }[];
  craftWords?: PhonicsWordItem[];
  syllableWords?: SyllableWordItem[];
  bridgeSentences?: SentenceBridgeItem[];
  stories?: StoryItem[];
  dailyPhraseIds: string[];
  rewardPropId: string;
  rewardPropName: string;
}

export interface CurriculumBundle {
  phonics: PhonicsCurriculum;
  sightWords: SightWordItem[];
  dailyPhrases: DailyPhraseItem[];
  islands: IslandDefinition[];
}
