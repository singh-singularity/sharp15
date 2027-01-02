import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { ChoiceRound, GameDefinition, Localized, Rng } from '../types';
import { option } from './util';

/** A typed-answer round (senior-friendly number pad). */
export interface NumberRound {
  kind: 'number';
  prompt: Localized;
  display?: string;
  answer: number;
  unit?: Localized;
}

function numberRound(prompt: Localized, answer: number, display?: string): NumberRound {
  return {
    kind: 'number',
    prompt,
    answer,
    ...(display === undefined ? {} : { display }),
  };
}

interface Question {
  prompt: Localized;
  answer: number;
}

const BAZAAR_ITEMS = [
  loc('potatoes', 'आलू'),
  loc('tomatoes', 'टमाटर'),
  loc('onions', 'प्याज़'),
] as const;

/** Cost price, selling price, profit or loss. Real market sums, in rupees. */
function costSellingQuestion(level: number, rng: Rng): Question {
  const item = rng.pick(BAZAAR_ITEMS);
  if (level <= 8) {
    const cost = rng.int(15, 45);
    const gain = rng.int(4, 18);
    return {
      prompt: loc(
        `A kilo of ${item.en} has a cost price of ${cost} rupees and a selling price of ${cost + gain} rupees. What is the profit?`,
        `एक किलो ${item.hi} का लागत मूल्य ${cost} रुपये है और बिक्री मूल्य ${cost + gain} रुपये है। कितना लाभ हुआ?`,
      ),
      answer: gain,
    };
  }
  if (level <= 12) {
    if (rng.chance(0.5)) {
      const cost = rng.pick([20, 25, 30, 35]);
      const change = rng.pick([4, 5, 6, 8, 10]);
      const sell = cost + change;
      const kg = rng.int(2, 5);
      return {
        prompt: loc(
          `The cost price of ${item.en} is ${cost} rupees a kilo. The selling price is ${sell} rupees a kilo. What is the profit on ${kg} kilos?`,
          `${item.hi} का लागत मूल्य ${cost} रुपये किलो है और बिक्री मूल्य ${sell} रुपये किलो है। ${kg} किलो पर कितना लाभ होगा?`,
        ),
        answer: change * kg,
      };
    }
    const kg = rng.int(2, 5);
    const price = rng.pick([30, 40, 50]);
    return {
      prompt: loc(
        `Potatoes cost ${price} rupees a kilo. How much for ${kg} kilos?`,
        `आलू ${price} रुपये किलो है। ${kg} किलो के कितने रुपये?`,
      ),
      answer: kg * price,
    };
  }
  if (level <= 16) {
    if (rng.chance(0.5)) {
      const cost = rng.pick([60, 80, 100, 120]);
      const change = rng.pick([5, 8, 10, 12, 15]);
      const kg = rng.int(2, 4);
      if (rng.chance(0.5)) {
        const sell = cost + change;
        return {
          prompt: loc(
            `You buy ${item.en} at a cost price of ${cost} rupees a kilo and sell it at ${sell} rupees a kilo. What is the profit on ${kg} kilos?`,
            `आप ${item.hi} ${cost} रुपये किलो के लागत मूल्य पर खरीदते हैं और ${sell} रुपये किलो पर बेचते हैं। ${kg} किलो पर कितना लाभ होगा?`,
          ),
          answer: change * kg,
        };
      }
      const sell = cost - change;
      return {
        prompt: loc(
          `You buy ${item.en} at a cost price of ${cost} rupees a kilo and sell it at ${sell} rupees a kilo. What is the loss on ${kg} kilos?`,
          `आप ${item.hi} ${cost} रुपये किलो के लागत मूल्य पर खरीदते हैं और ${sell} रुपये किलो पर बेचते हैं। ${kg} किलो पर कितनी हानि होगी?`,
        ),
        answer: change * kg,
      };
    }
    const pay = rng.pick([200, 500]);
    const a = rng.int(35, 90);
    const b = rng.int(20, 85);
    return {
      prompt: loc(
        `You buy two things for ${a} rupees and ${b} rupees. You pay ${pay} rupees. How much change do you get?`,
        `आप ${a} रुपये और ${b} रुपये की दो चीज़ें खरीदते हैं। ${pay} रुपये दिए। कितने रुपये वापस मिलेंगे?`,
      ),
      answer: pay - (a + b),
    };
  }
  const variant = rng.pick(['discount', 'split', 'items', 'costSelling'] as const);
  if (variant === 'discount') {
    const price = rng.pick([350, 450, 650]);
    const percent = rng.pick([10, 20]);
    const off = (price * percent) / 100;
    return {
      prompt: loc(
        `A saree costs ${price} rupees. Today it has ${percent} percent off. What is the new price?`,
        `एक साड़ी ${price} रुपये की है। आज उस पर ${percent} प्रतिशत छूट है। नया दाम क्या है?`,
      ),
      answer: price - off,
    };
  }
  if (variant === 'split') {
    const each = rng.int(45, 85);
    const people = rng.pick([4, 5, 6]);
    const total = each * people;
    return {
      prompt: loc(
        `A bill of ${total} rupees is split equally among ${people} people. How much does each person pay?`,
        `${total} रुपये का बिल ${people} लोगों में बराबर बाँटा गया। हर व्यक्ति कितने रुपये देगा?`,
      ),
      answer: each,
    };
  }
  if (variant === 'costSelling') {
    const cost = rng.pick([90, 120, 150, 180, 200]);
    const change = rng.pick([10, 15, 20, 25, 30]);
    const kg = rng.int(3, 6);
    const sell = rng.chance(0.5) ? cost + change : cost - change;
    const word = sell > cost ? loc('profit', 'लाभ') : loc('loss', 'हानि');
    return {
      prompt: loc(
        `A shopkeeper buys ${item.en} at a cost price of ${cost} rupees a kilo and sells it at ${sell} rupees a kilo. What is the ${word.en} on ${kg} kilos?`,
        `एक दुकानदार ${item.hi} ${cost} रुपये किलो के लागत मूल्य पर खरीदता है और ${sell} रुपये किलो पर बेचता है। ${kg} किलो पर कितनी ${word.hi} होगी?`,
      ),
      answer: change * kg,
    };
  }
  const n = rng.int(3, 6);
  const p = rng.int(15, 45);
  return {
    prompt: loc(
      `${n} items at ${p} rupees each. What is the total?`,
      `हर चीज़ ${p} रुपये की है और आप ${n} चीज़ें लेते हैं। कुल कितने रुपये?`,
    ),
    answer: n * p,
  };
}

/** Word problems at the bazaar. Bigger numbers and more steps as the level rises. */
function bazaarQuestion(level: number, rng: Rng): Question {
  if (level <= 4) {
    const a = rng.int(5, 20);
    const b = rng.int(5, 20);
    return {
      prompt: loc(
        `You buy vegetables for ${a} rupees and fruit for ${b} rupees. How much in all?`,
        `आप ${a} रुपये की सब्ज़ी और ${b} रुपये का फल लेते हैं। कुल कितने रुपये?`,
      ),
      answer: a + b,
    };
  }
  if (level <= 8) {
    if (rng.chance(0.5)) return costSellingQuestion(level, rng);
    const pay = rng.pick([50, 100]);
    const cost = rng.int(11, pay - 5);
    return {
      prompt: loc(
        `You pay ${pay} rupees for an item that costs ${cost} rupees. How much change do you get?`,
        `आपने ${pay} रुपये दिए और सामान ${cost} रुपये का है। कितने रुपये वापस मिलेंगे?`,
      ),
      answer: pay - cost,
    };
  }
  return costSellingQuestion(level, rng);
}

export const bazaarMaths: GameDefinition<NumberRound> = {
  id: 'bazaar-maths',
  domain: 'logic',
  inputs: ['touch', 'audio'],
  levels: [1, 20],
  rounds: 8,
  fastMs: 12000,
  title: loc('Bazaar Maths', 'बाज़ार का हिसाब'),
  instructions: loc(
    'Hear the market question. Type the right answer in rupees. Take your time.',
    'बाज़ार का सवाल सुनिए। सही जवाब रुपये में लिखिए। आराम से सोचिए।',
  ),
  createRound(level, rng) {
    const { prompt, answer } = bazaarQuestion(level, rng);
    return numberRound(prompt, answer);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

/** Quick sums: bigger numbers, more steps, and multiplying as the level rises. */
function mentalMathQuestion(level: number, rng: Rng): Question {
  type Kind = 'add' | 'sub' | 'mul' | 'div' | 'missing' | 'three' | 'percent' | 'twoStep';
  let kind: Kind;
  if (level <= 4) kind = rng.pick(['add', 'sub', 'mul', 'div'] as const);
  else if (level <= 8) kind = rng.pick(['add', 'sub', 'mul', 'div', 'missing'] as const);
  else if (level <= 12) kind = rng.pick(['add', 'sub', 'mul', 'div', 'three'] as const);
  else if (level <= 16) kind = rng.pick(['three', 'mul', 'div', 'percent', 'missing'] as const);
  else kind = rng.pick(['three', 'mul', 'div', 'percent', 'twoStep'] as const);

  const plus = (a: number, b: number): Question => ({
    prompt: loc(
      `What is ${a} + ${b}?`,
      `${a} और ${b} का जोड़ कितना है?`,
    ),
    answer: a + b,
  });
  const minus = (a: number, b: number): Question => ({
    prompt: loc(
      `What is ${a} − ${b}?`,
      `${a} में से ${b} घटाने पर कितना बचेगा?`,
    ),
    answer: a - b,
  });
  const times = (a: number, b: number): Question => ({
    prompt: loc(
      `What is ${a} × ${b}?`,
      `${a} × ${b} कितना है?`,
    ),
    answer: a * b,
  });
  const divide = (a: number, b: number): Question => ({
    prompt: loc(
      `What is ${a} ÷ ${b}?`,
      `${a} ÷ ${b} कितना है?`,
    ),
    answer: a / b,
  });

  switch (kind) {
    case 'add': {
      if (level <= 4) return plus(rng.int(4, 9), rng.int(3, 9));
      if (level <= 8) return plus(rng.int(14, 49), rng.int(13, 49));
      return plus(rng.int(48, 89), rng.int(27, 68));
    }
    case 'sub': {
      if (level <= 4) {
        const a = rng.int(11, 18);
        return minus(a, rng.int(2, 9));
      }
      if (level <= 8) return minus(rng.int(40, 85), rng.int(12, 39));
      return minus(rng.int(92, 160), rng.int(25, 78));
    }
    case 'mul': {
      if (level <= 4) return times(rng.int(2, 5), rng.int(2, 5));
      if (level <= 8) return times(rng.int(2, 7), rng.int(3, 9));
      if (level <= 12) return times(rng.int(11, 19), rng.int(2, 9));
      if (level <= 16) return times(rng.int(11, 19), rng.int(11, 19));
      return times(rng.int(13, 25), rng.int(11, 19));
    }
    case 'div': {
      let divisor: number;
      let quotient: number;
      if (level <= 4) {
        divisor = rng.int(2, 4);
        quotient = rng.int(2, 5);
      } else if (level <= 8) {
        divisor = rng.int(3, 7);
        quotient = rng.int(3, 9);
      } else if (level <= 12) {
        divisor = rng.int(3, 9);
        quotient = rng.int(8, 14);
      } else if (level <= 16) {
        divisor = rng.int(11, 15);
        quotient = rng.int(6, 12);
      } else {
        divisor = rng.int(12, 25);
        quotient = rng.int(4, 12);
      }
      return divide(divisor * quotient, divisor);
    }
    case 'missing': {
      const total = level <= 8 ? rng.int(10, 20) : rng.int(35, 120);
      const shown = rng.int(3, total - 2);
      return {
        prompt: loc(
          `${shown} + ? = ${total}. What is the missing number?`,
          `${shown} + ? = ${total}। खाली जगह में कौन-सी संख्या आएगी?`,
        ),
        answer: total - shown,
      };
    }
    case 'three': {
      if (level <= 12) {
        const a = rng.int(15, 48);
        const b = rng.int(12, 39);
        const c = rng.int(5, 20);
        return {
          prompt: loc(
            `What is ${a} + ${b} + ${c}?`,
            `${a} + ${b} + ${c} कितना है?`,
          ),
          answer: a + b + c,
        };
      }
      const a = rng.int(425, 589);
      const b = rng.int(112, 289);
      const c = rng.int(40, 120);
      return {
        prompt: loc(
          `What is ${a} + ${b} − ${c}?`,
          `${a} + ${b} − ${c} कितना है?`,
        ),
        answer: a + b - c,
      };
    }
    case 'percent': {
      const percent = rng.pick([10, 20, 25, 50] as const);
      const step = percent === 25 ? 4 : percent === 20 ? 5 : percent === 50 ? 2 : 10;
      const base = rng.int(4, 24) * step;
      return {
        prompt: loc(
          `What is ${percent}% of ${base}?`,
          `${base} का ${percent}% कितना है?`,
        ),
        answer: (base * percent) / 100,
      };
    }
    case 'twoStep': {
      const variant = rng.pick(['divideThenTimes', 'addThenTimes'] as const);
      if (variant === 'divideThenTimes') {
        const divisor = rng.int(6, 9);
        const quotient = rng.int(4, 12);
        const c = rng.int(5, 12);
        return {
          prompt: loc(
            `What is (${divisor * quotient} ÷ ${divisor}) × ${c}?`,
            `(${divisor * quotient} ÷ ${divisor}) × ${c} कितना है?`,
          ),
          answer: quotient * c,
        };
      }
      const a = rng.int(12, 35);
      const b = rng.int(8, 24);
      const c = rng.int(3, 7);
      return {
        prompt: loc(
          `What is (${a} + ${b}) × ${c}?`,
          `(${a} + ${b}) × ${c} कितना है?`,
        ),
        answer: (a + b) * c,
      };
    }
  }
}

export const mentalMaths: GameDefinition<NumberRound> = {
  id: 'mental-maths',
  domain: 'logic',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 10,
  fastMs: 8000,
  title: loc('Quick Maths', 'तेज़ हिसाब'),
  instructions: loc(
    'A sum appears. Type the answer and tap Check. The sums get bigger as you do well.',
    'एक सवाल दिखता है। जवाब लिखकर “जाँचिए” दबाइए। आप जितना अच्छा करेंगे, सवाल उतने बड़े होंगे।',
  ),
  createRound(level, rng) {
    const { prompt, answer } = mentalMathQuestion(level, rng);
    return numberRound(prompt, answer);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export type RuleKey = 'red' | 'round' | 'fruit' | 'green';

export interface RuleRound {
  kind: 'rule';
  rule: { key: RuleKey; label: Localized };
  item: { emoji: string; label: Localized };
  shouldTap: boolean;
  prompt: Localized;
  tapLabel: Localized;
  skipLabel: Localized;
}

export const RULE_LABELS: Record<RuleKey, Localized> = {
  red: loc('Tap if it is RED', 'लाल हो तो दबाइए'),
  round: loc('Tap if it is ROUND', 'गोल हो तो दबाइए'),
  fruit: loc('Tap if it is a FRUIT', 'फल हो तो दबाइए'),
  green: loc('Tap if it is GREEN', 'हरे रंग का हो तो दबाइए'),
};

interface RuleItem {
  emoji: string;
  label: Localized;
  tags: RuleKey[];
}

const RULE_ITEMS: RuleItem[] = [
  { emoji: '🍎', label: loc('Apple', 'सेब'), tags: ['red', 'round', 'fruit'] },
  { emoji: '🌹', label: loc('Rose', 'गुलाब'), tags: ['red'] },
  { emoji: '❤️', label: loc('Heart', 'दिल'), tags: ['red'] },
  { emoji: '🍓', label: loc('Strawberry', 'स्ट्रॉबेरी'), tags: ['red', 'fruit'] },
  { emoji: '🍌', label: loc('Banana', 'केला'), tags: ['fruit'] },
  { emoji: '🍇', label: loc('Grapes', 'अंगूर'), tags: ['fruit'] },
  { emoji: '🥭', label: loc('Mango', 'आम'), tags: ['fruit'] },
  { emoji: '🍊', label: loc('Orange', 'संतरा'), tags: ['round', 'fruit'] },
  { emoji: '🏀', label: loc('Ball', 'गेंद'), tags: ['round'] },
  { emoji: '🪙', label: loc('Coin', 'सिक्का'), tags: ['round'] },
  { emoji: '🍽️', label: loc('Plate', 'थाली'), tags: ['round'] },
  { emoji: '🌳', label: loc('Tree', 'पेड़'), tags: ['green'] },
  { emoji: '🍀', label: loc('Clover', 'तिपतिया'), tags: ['green'] },
  { emoji: '🥦', label: loc('Broccoli', 'हरी गोभी'), tags: ['green'] },
  { emoji: '🥒', label: loc('Cucumber', 'खीरा'), tags: ['green'] },
  { emoji: '🌶️', label: loc('Chilli', 'हरी मिर्च'), tags: ['green'] },
];

export const SORT_RULE_ROUNDS = 9;

export const sortByRule: GameDefinition<RuleRound> = {
  id: 'sort-by-the-rule',
  domain: 'logic',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: SORT_RULE_ROUNDS,
  title: loc('Sort by the Rule', 'नियम से छाँटिए'),
  instructions: loc(
    'Read the rule at the top. A picture appears. Tap it only when it follows the rule. The rule can change.',
    'ऊपर नियम पढ़िए। एक तस्वीर आती है। नियम मिले तभी उसे दबाइए। नियम बदल सकता है।',
  ),
  createRound(level, rng, trial) {
    const rules: RuleKey[] =
      level <= 5
        ? ['red', 'round']
        : level <= 10
          ? ['red', 'round', 'fruit']
          : ['red', 'round', 'fruit', 'green'];
    const block = Math.floor(trial / 3);
    const ruleKey = rules[(block + trial) % rules.length] as RuleKey;
    const shouldTap = trial === 0 ? true : rng.chance(0.5);
    const pool = RULE_ITEMS.filter((item) => item.tags.includes(ruleKey) === shouldTap);
    const item = rng.pick(pool);
    return {
      kind: 'rule',
      rule: { key: ruleKey, label: RULE_LABELS[ruleKey] },
      item: { emoji: item.emoji, label: item.label },
      shouldTap,
      prompt: loc(
        'Tap the picture only if it follows the rule.',
        'नियम सही हो तभी तस्वीर दबाइए।',
      ),
      tapLabel: loc('Tap', 'दबाइए'),
      skipLabel: loc('Skip', 'छोड़िए'),
    };
  },
  asChoice(round) {
    return {
      kind: 'choice',
      display: round.item.emoji,
      prompt: round.rule.label,
      options: [option(round.tapLabel), option(round.skipLabel)],
      correctIndex: round.shouldTap ? 0 : 1,
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export type { ChoiceRound };
