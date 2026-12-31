import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { ChoiceRound, GameDefinition, Localized } from '../types';
import { makeChoice, option } from './util';

export interface VoiceRound {
  kind: 'voice';
  emoji: string;
  clue: Localized;
  prompt: Localized;
  accepted: string[];
  /** The first option is always a correct answer. */
  fallbackOptions: string[];
}

const NAME_ITEMS: Array<{ emoji: string; clue: Localized; answers: { en: string[]; hi: string[] } }> = [
  { emoji: '🥛', clue: loc('You drink chai from it.', 'इसमें चाय पीते हैं।'), answers: { en: ['glass', 'cup', 'tumbler'], hi: ['गिलास', 'कप'] } },
  { emoji: '🥄', clue: loc('You eat with it.', 'इससे खाना खाते हैं।'), answers: { en: ['spoon'], hi: ['चम्मच'] } },
  { emoji: '🪑', clue: loc('You sit on it.', 'इस पर बैठते हैं।'), answers: { en: ['chair', 'seat'], hi: ['कुर्सी'] } },
  { emoji: '🔑', clue: loc('It opens a lock.', 'यह ताला खोलती है।'), answers: { en: ['key'], hi: ['चाबी'] } },
  { emoji: '🕰️', clue: loc('It shows the time.', 'यह समय बताती है।'), answers: { en: ['clock', 'watch'], hi: ['घड़ी'] } },
  { emoji: '☂️', clue: loc('You use it in the rain.', 'बारिश में इसका उपयोग होता है।'), answers: { en: ['umbrella'], hi: ['छाता'] } },
  { emoji: '🐘', clue: loc('A big animal with a long trunk.', 'लंबी सूँड वाला बड़ा जानवर।'), answers: { en: ['elephant'], hi: ['हाथी'] } },
  { emoji: '🚲', clue: loc('It has two wheels and pedals.', 'इसके दो पहिए और पैडल होते हैं।'), answers: { en: ['bicycle', 'cycle', 'bike'], hi: ['साइकिल'] } },
  { emoji: '🌙', clue: loc('It shines in the night sky.', 'रात के आकाश में चमकता है।'), answers: { en: ['moon'], hi: ['चाँद', 'चांद'] } },
  { emoji: '🪔', clue: loc('A small lamp lit at Diwali.', 'दिवाली पर जलने वाला छोटा दीपक।'), answers: { en: ['lamp', 'diya', 'oil lamp', 'diva'], hi: ['दीया', 'दिया'] } },
  { emoji: '📖', clue: loc('You read it.', 'इसे पढ़ते हैं।'), answers: { en: ['book'], hi: ['किताब', 'पुस्तक'] } },
  { emoji: '🏠', clue: loc('You live in it.', 'इसमें रहते हैं।'), answers: { en: ['house', 'home'], hi: ['घर'] } },
  { emoji: '🐟', clue: loc('It swims in water.', 'यह पानी में तैरती है।'), answers: { en: ['fish'], hi: ['मछली'] } },
  { emoji: '🛺', clue: loc('It has three wheels and takes you around town.', 'इसके तीन पहिए हैं और यह शहर में घुमाता है।'), answers: { en: ['auto', 'auto rickshaw', 'rickshaw', 'tuk tuk'], hi: ['ऑटो', 'ऑटो रिक्शा', 'रिक्शा'] } },
  { emoji: '🪷', clue: loc('A pink flower that grows in ponds.', 'तालाब में उगने वाला गुलाबी फूल।'), answers: { en: ['lotus', 'kamal'], hi: ['कमल'] } },
  { emoji: '🛕', clue: loc('A place of prayer and worship.', 'पूजा-पाठ की जगह।'), answers: { en: ['temple', 'mandir'], hi: ['मंदिर'] } },
  { emoji: '🥡', clue: loc('You carry your lunch in it.', 'इसमें खाना साथ ले जाते हैं।'), answers: { en: ['tiffin', 'lunch box', 'box'], hi: ['टिफ़िन', 'डिब्बा'] } },
  { emoji: '🪁', clue: loc('You fly it on Makar Sankranti.', 'मकर संक्रांति पर इसे उड़ाते हैं।'), answers: { en: ['kite', 'patang'], hi: ['पतंग'] } },
];

export const nameItAloud: GameDefinition<VoiceRound> = {
  id: 'name-it-aloud',
  domain: 'language',
  inputs: ['voice', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Name It Aloud', 'नाम बोलिए'),
  instructions: loc(
    'A picture and a clue appear. Say the name out loud. Then tap Did it or Let’s try another.',
    'तस्वीर और एक इशारा दिखता है। नाम ज़ोर से बोलिए। फिर “बोल लिया” या “फिर कोशिश” दबाइए।',
  ),
  createRound(_level, rng) {
    const item = rng.pick(NAME_ITEMS);
    const others = rng.sample(NAME_ITEMS.filter((i) => i.emoji !== item.emoji), 2);
    const primary = item.answers.en[0] as string;
    return {
      kind: 'voice',
      emoji: item.emoji,
      clue: item.clue,
      prompt: loc('Say the name out loud.', 'इसका नाम ज़ोर से बोलिए।'),
      accepted: [...item.answers.en, ...item.answers.hi],
      fallbackOptions: [primary, ...others.map((o) => o.answers.en[0] as string)],
    };
  },
  asChoice(round) {
    const labels = round.fallbackOptions;
    return makeChoice(
      round.prompt,
      labels.map((l) => option(l, round.emoji)),
      labels.indexOf(round.fallbackOptions[0] as string),
      { display: `${round.emoji} ${round.clue.en} / ${round.clue.hi}` },
    );
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface ChainRound {
  kind: 'chain';
  startWord: string;
  letter: string;
  prompt: Localized;
  hint: Localized;
  /** The first option starts with the required letter. */
  fallbackOptions: string[];
}

const CHAIN_PAIRS: Array<[string, string]> = [
  ['Apple', 'E'],
  ['Egg', 'G'],
  ['Goat', 'T'],
  ['Tiger', 'R'],
  ['Rabbit', 'T'],
  ['Train', 'N'],
  ['Nest', 'T'],
  ['Tap', 'P'],
  ['Pot', 'T'],
  ['Sun', 'N'],
  ['Net', 'T'],
  ['Tree', 'E'],
  ['English', 'H'],
  ['Hat', 'T'],
  ['Umbrella', 'A'],
  ['Ant', 'T'],
  ['Lemon', 'N'],
  ['Nose', 'E'],
  ['Ear', 'R'],
  ['Ring', 'G'],
];

const EXAMPLE_WORDS: Record<string, string> = {
  A: 'Apple',
  E: 'Elephant',
  G: 'Goat',
  H: 'Hat',
  N: 'Nest',
  P: 'Pot',
  R: 'River',
  T: 'Tiger',
};

export const wordChain: GameDefinition<ChainRound> = {
  id: 'word-chain',
  domain: 'language',
  inputs: ['voice', 'touch'],
  levels: [1, 20],
  rounds: 5,
  title: loc('Word Chain', 'शब्दों की माला'),
  instructions: loc(
    'A word appears. Say a new word that starts with the last letter of that word.',
    'एक शब्द दिखता है। उसके आख़िरी अक्षर से शुरू होने वाला नया शब्द बोलिए।',
  ),
  createRound(_level, rng) {
    const [startWord, letter] = rng.pick(CHAIN_PAIRS) as [string, string];
    const otherLetters = ['B', 'D', 'K', 'M', 'S'].filter((l) => l !== letter);
    const wrong = rng.sample(otherLetters, 2).map((l) => EXAMPLE_WORDS[l] ?? `${l}…`);
    return {
      kind: 'chain',
      startWord,
      letter,
      prompt: loc(
        `Say a word that starts with "${letter}".`,
        `"${letter}" अक्षर से शुरू होने वाला एक शब्द बोलिए।`,
      ),
      hint: loc(`Last letter is ${letter}.`, `आख़िरी अक्षर है ${letter}।`),
      fallbackOptions: [EXAMPLE_WORDS[letter] ?? `${letter}…`, ...wrong],
    };
  },
  asChoice(round) {
    return {
      kind: 'choice',
      display: `${round.startWord} → ?`,
      prompt: round.prompt,
      options: round.fallbackOptions.map((w) => option(w)),
      correctIndex: 0,
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface JumbleRound {
  kind: 'jumble';
  word: string;
  letters: string[];
  emoji: string;
  hint: Localized;
  prompt: Localized;
  eraseLabel: Localized;
}

interface JumbleWord {
  word: string;
  emoji: string;
  hint: Localized;
}

const JUMBLE_WORDS: JumbleWord[] = [
  { word: 'CAT', emoji: '🐈', hint: loc('A pet that says meow.', 'म्याऊँ करने वाला पालतू जानवर।') },
  { word: 'DOG', emoji: '🐕', hint: loc('A pet that barks.', 'भौंकने वाला पालतू जानवर।') },
  { word: 'SUN', emoji: '☀️', hint: loc('It shines in the day sky.', 'दिन के आकाश में चमकता है।') },
  { word: 'BUS', emoji: '🚌', hint: loc('A big vehicle for many people.', 'बहुत लोगों की बड़ी गाड़ी।') },
  { word: 'TEA', emoji: '🍵', hint: loc('You drink it hot with milk.', 'दूध के साथ गरम पीते हैं।') },
  { word: 'KEY', emoji: '🔑', hint: loc('It opens a lock.', 'यह ताला खोलती है।') },
  { word: 'CUP', emoji: '🥛', hint: loc('You drink from it.', 'इसमें से पीते हैं।') },
  { word: 'HAT', emoji: '🎩', hint: loc('You wear it on your head.', 'सिर पर पहनते हैं।') },
  { word: 'MILK', emoji: '🥛', hint: loc('A white drink.', 'सफ़ेद पेय।') },
  { word: 'RICE', emoji: '🍚', hint: loc('You eat it with dal.', 'दाल के साथ खाते हैं।') },
  { word: 'BOOK', emoji: '📖', hint: loc('You read it.', 'इसे पढ़ते हैं।') },
  { word: 'FISH', emoji: '🐟', hint: loc('It swims in water.', 'पानी में तैरती है।') },
  { word: 'LAMP', emoji: '🪔', hint: loc('It gives light.', 'रोशनी देता है।') },
  { word: 'ROSE', emoji: '🌹', hint: loc('A red flower.', 'लाल फूल।') },
  { word: 'CHAIR', emoji: '🪑', hint: loc('You sit on it.', 'इस पर बैठते हैं।') },
  { word: 'BREAD', emoji: '🍞', hint: loc('You eat it for breakfast.', 'नाश्ते में खाते हैं।') },
  { word: 'TIGER', emoji: '🐅', hint: loc('A big striped animal.', 'धारियों वाला बड़ा जानवर।') },
  { word: 'CLOCK', emoji: '🕰️', hint: loc('It shows the time.', 'यह समय बताती है।') },
  { word: 'HOUSE', emoji: '🏠', hint: loc('You live in it.', 'इसमें रहते हैं।') },
  { word: 'LEMON', emoji: '🍋', hint: loc('A sour fruit.', 'खट्टा फल।') },
  { word: 'WATER', emoji: '💧', hint: loc('You drink it every day.', 'रोज़ पीते हैं।') },
  { word: 'BANANA', emoji: '🍌', hint: loc('A yellow fruit.', 'पीला फल।') },
  { word: 'ORANGE', emoji: '🍊', hint: loc('A round fruit with a peel.', 'छिलके वाला गोल फल।') },
  { word: 'GARDEN', emoji: '🌳', hint: loc('You grow plants there.', 'वहाँ पौधे उगते हैं।') },
  { word: 'MIRROR', emoji: '🪞', hint: loc('You see your face in it.', 'इसमें चेहरा दिखता है।') },
  { word: 'FLOWER', emoji: '🌸', hint: loc('A plant with pretty petals.', 'सुंदर पंखुड़ियों वाला पौधा।') },
  { word: 'ROTI', emoji: '🫓', hint: loc('You eat it with dal or sabzi.', 'दाल या सब्ज़ी के साथ खाते हैं।') },
  { word: 'SARI', emoji: '🥻', hint: loc('A long Indian dress for women.', 'महिलाओं का लंबा भारतीय पहनावा।') },
  { word: 'DIYA', emoji: '🪔', hint: loc('A small lamp lit at Diwali.', 'दिवाली पर जलने वाला छोटा दीपक।') },
  { word: 'AUTO', emoji: '🛺', hint: loc('Three wheels and no doors.', 'तीन पहिए, दरवाज़े नहीं।') },
  { word: 'THALI', emoji: '🍽️', hint: loc('A plate with many foods.', 'कई तरह के खाने वाली थाली।') },
  { word: 'KURTA', emoji: '👕', hint: loc('A long shirt worn with pyjamas.', 'पायजामे के साथ पहना जाने वाला लंबा कुरता।') },
  { word: 'TULSI', emoji: '🌿', hint: loc('A holy plant kept near the door.', 'दरवाज़े के पास रखा पवित्र पौधा।') },
  { word: 'SAMOSA', emoji: '🥟', hint: loc('A fried snack with potato filling.', 'आलू भरवाँ तला हुआ नाश्ता।') },
  { word: 'MANDIR', emoji: '🛕', hint: loc('A place of prayer.', 'पूजा की जगह।') },
];

/** Letters in the jumbled word at a level: 3 → 6 letters. */
export function jumbleLengthFor(level: number): number {
  if (level <= 4) return 3;
  if (level <= 8) return 4;
  if (level <= 12) return 5;
  if (level <= 16) return 5;
  return 6;
}

export const wordJumble: GameDefinition<JumbleRound> = {
  id: 'word-jumble',
  domain: 'language',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 8,
  title: loc('Word Jumble', 'अक्षर जोड़िए'),
  instructions: loc(
    'The letters of a word are mixed up. Tap the letters in the right order to make the word. The picture is a clue.',
    'शब्द के अक्षर आगे-पीछे हैं। सही क्रम में अक्षर दबाकर शब्द बनाइए। तस्वीर से इशारा मिलेगा।',
  ),
  createRound(level, rng) {
    const length = jumbleLengthFor(level);
    const bank = JUMBLE_WORDS.filter((w) => w.word.length === length);
    const item = rng.pick(bank);
    const letters = rng.shuffle(item.word.split(''));
    if (letters.join('') === item.word) {
      [letters[0], letters[1]] = [letters[1] as string, letters[0] as string];
    }
    return {
      kind: 'jumble',
      word: item.word,
      letters,
      emoji: item.emoji,
      hint: item.hint,
      prompt: loc('Tap the letters in the right order.', 'सही क्रम में अक्षर दबाइए।'),
      eraseLabel: loc('Erase', 'मिटाइए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface FluencyRound {
  kind: 'fluency';
  category: Localized;
  durationS: number;
  minItems: number;
  examples: string[];
  prompt: Localized;
  doneLabel: Localized;
  selfReportYes: Localized;
  selfReportNo: Localized;
}

const CATEGORIES: Array<{ category: Localized; examples: string[] }> = [
  { category: loc('animals', 'जानवर'), examples: ['dog', 'cat', 'cow'] },
  { category: loc('fruits', 'फल'), examples: ['apple', 'banana', 'mango'] },
  { category: loc('vegetables', 'सब्ज़ियाँ'), examples: ['potato', 'onion', 'tomato'] },
  { category: loc('things in the kitchen', 'रसोई की चीज़ें'), examples: ['spoon', 'plate', 'cup'] },
  { category: loc('clothes', 'कपड़े'), examples: ['shirt', 'saree', 'cap'] },
];

export const CATEGORY_FLUENCY_SECONDS = 60;

export const categoryFluency: GameDefinition<FluencyRound> = {
  id: 'category-fluency',
  domain: 'language',
  inputs: ['voice', 'touch'],
  levels: [1, 20],
  rounds: 1,
  title: loc('Category Fluency', 'एक श्रेणी, कई नाम'),
  instructions: loc(
    'You get one category and one minute. Say as many different names from that category as you can.',
    'एक श्रेणी और एक मिनट मिलेगा। उस श्रेणी के जितने अलग-अलग नाम याद आएँ, बोलिए।',
  ),
  createRound(_level, rng) {
    const c = rng.pick(CATEGORIES);
    return {
      kind: 'fluency',
      category: c.category,
      durationS: CATEGORY_FLUENCY_SECONDS,
      minItems: 3,
      examples: c.examples,
      prompt: loc(
        `Name things from this category: ${c.category.en}.`,
        `इस श्रेणी से नाम बोलिए: ${c.category.hi}।`,
      ),
      doneLabel: loc('Done', 'पूरा हुआ'),
      selfReportYes: loc('Yes, I said 3 or more', 'हाँ, तीन या ज़्यादा बोले'),
      selfReportNo: loc('Not yet', 'अभी नहीं'),
    };
  },
  asChoice(round) {
    return {
      kind: 'choice',
      display: round.category.en,
      prompt: round.prompt,
      options: [option(round.selfReportYes), option(round.selfReportNo)],
      correctIndex: 0,
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

interface ReadItem {
  sentence: Localized;
  question: Localized;
  answers: Localized[];
}

const READ_BANK: ReadItem[] = [
  {
    sentence: loc('Meena went to the market to buy vegetables.', 'मीना सब्ज़ी खरीदने बाज़ार गई।'),
    question: loc('Where did Meena go?', 'मीना कहाँ गई?'),
    answers: [loc('To the market', 'बाज़ार'), loc('To the clinic', 'दवाखाने'), loc('To the park', 'बाग़')],
  },
  {
    sentence: loc('Ravi takes his medicine after breakfast every day.', 'रवि रोज़ नाश्ते के बाद अपनी दवा लेते हैं।'),
    question: loc('When does Ravi take his medicine?', 'रवि दवा कब लेते हैं?'),
    answers: [loc('After breakfast', 'नाश्ते के बाद'), loc('Before sleeping', 'सोने से पहले'), loc('At noon', 'दोपहर में')],
  },
  {
    sentence: loc('The blue bus stops near the temple at nine.', 'नीली बस नौ बजे मंदिर के पास रुकती है।'),
    question: loc('Which bus stops near the temple?', 'मंदिर के पास कौन-सी बस रुकती है?'),
    answers: [loc('The blue bus', 'नीली बस'), loc('The red bus', 'लाल बस'), loc('The green bus', 'हरी बस')],
  },
  {
    sentence: loc('Sunita keeps her reading glasses beside the lamp.', 'सुनीता अपना चश्मा लैंप के पास रखती हैं।'),
    question: loc('Where are Sunita’s glasses?', 'सुनीता का चश्मा कहाँ है?'),
    answers: [loc('Beside the lamp', 'लैंप के पास'), loc('On the bed', 'बिस्तर पर'), loc('In the kitchen', 'रसोई में')],
  },
  {
    sentence: loc('The grandchild calls every Sunday morning at ten.', 'पोती हर रविवार सुबह दस बजे फ़ोन करती है।'),
    question: loc('When does the grandchild call?', 'पोती कब फ़ोन करती है?'),
    answers: [loc('Sunday morning at ten', 'रविवार सुबह दस बजे'), loc('Saturday evening', 'शनिवार शाम'), loc('Monday morning', 'सोमवार सुबह')],
  },
  {
    sentence: loc('Mohan keeps the spare key under the tulsi pot.', 'मोहन अतिरिक्त चाबी तुलसी के गमले के नीचे रखते हैं।'),
    question: loc('Where is the spare key?', 'अतिरिक्त चाबी कहाँ है?'),
    answers: [loc('Under the tulsi pot', 'तुलसी के गमले के नीचे'), loc('On the fridge', 'फ़्रिज के ऊपर'), loc('In the drawer', 'दराज़ में')],
  },
  {
    sentence: loc('Kamala lights a diya at the temple every Tuesday.', 'कमला हर मंगलवार मंदिर में दीया जलाती हैं।'),
    question: loc('What does Kamala light?', 'कमला क्या जलाती हैं?'),
    answers: [loc('A diya', 'दीया'), loc('A candle', 'मोमबत्ती'), loc('A stove', 'चूल्हा')],
  },
  {
    sentence: loc('The auto dropped Sharma ji at the station at six.', 'ऑटो ने शर्मा जी को छह बजे स्टेशन छोड़ा।'),
    question: loc('Where did the auto drop Sharma ji?', 'ऑटो ने शर्मा जी को कहाँ छोड़ा?'),
    answers: [loc('At the station', 'स्टेशन पर'), loc('At the clinic', 'दवाखाने पर'), loc('At the market', 'बाज़ार में')],
  },
  {
    sentence: loc('Every evening the children fly kites from the roof.', 'हर शाम बच्चे छत से पतंग उड़ाते हैं।'),
    question: loc('What do the children fly?', 'बच्चे क्या उड़ाते हैं?'),
    answers: [loc('Kites', 'पतंगें'), loc('Paper planes', 'कागज़ के जहाज़'), loc('Balloons', 'गुब्बारे')],
  },
];

export const readAndRecall: GameDefinition<ChoiceRound> = {
  id: 'read-and-recall',
  domain: 'language',
  inputs: ['touch', 'voice'],
  levels: [1, 20],
  rounds: 4,
  title: loc('Read & Recall', 'पढ़िए और याद कीजिए'),
  instructions: loc(
    'Read the line aloud. Then answer the question about it.',
    'पंक्ति ज़ोर से पढ़िए। फिर उसके बारे में सवाल का जवाब दीजिए।',
  ),
  createRound(level, rng) {
    const poolSize = Math.min(READ_BANK.length, 2 + Math.floor(level / 3));
    const item = rng.pick(READ_BANK.slice(0, poolSize));
    const { options, correctIndex } = (() => {
      const order = rng.shuffle([0, 1, 2]);
      return { options: order.map((i) => item.answers[i] as Localized), correctIndex: order.indexOf(0) };
    })();
    return {
      ...makeChoice(
        item.question,
        options.map((a) => option(a)),
        correctIndex,
        { display: item.sentence.en },
      ),
      displayLocalized: item.sentence,
    };
  },
  asChoice: (round) => round,
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};
