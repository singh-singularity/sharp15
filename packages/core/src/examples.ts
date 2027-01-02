import type { BankTypeId } from './questionBank';
import { loc, type ChoiceRound, type Localized } from './types';

/**
 * Example question and worked method for each question-bank type.
 * The help panel shows a different question from the one on screen.
 */
export interface QuestionExample {
  typeId: BankTypeId;
  prompt: Localized;
  display?: string;
  answer: Localized;
  steps: readonly Localized[];
}

type ExampleCandidate = Omit<QuestionExample, 'typeId'>;

function candidate(
  prompt: Localized,
  display: string | undefined,
  answer: Localized,
  steps: readonly Localized[],
): ExampleCandidate {
  return {
    prompt,
    ...(display === undefined ? {} : { display }),
    answer,
    steps,
  };
}

const QUESTION_RECALL = loc('Which number did you see?', 'आपने कौन-सी संख्या देखी थी?');
const HOW_MANY = loc('How many did you see?', 'आपने कितने देखे?');
const WHAT_NEXT_NUMBER = loc('What number comes next?', 'अगली संख्या कौन-सी है?');
const WHAT_NEXT = loc('What comes next?', 'अगला क्या आएगा?');
const ODD_ONE = loc('Which one is different?', 'इनमें से अलग कौन-सा है?');
const MIRROR_ROW = loc(
  'Which row is the left-right mirror of this one?',
  'इस पंक्ति का बाएँ-दाएँ पलटा कौन-सी पंक्ति है?',
);

const EXAMPLES: Record<BankTypeId, readonly ExampleCandidate[]> = {
  'number-recall': [
    candidate(QUESTION_RECALL, '4 7 2', loc('472', '472'), [
      loc('Look at the digits in order: 4, 7, 2.', 'अंकों को क्रम से देखिए: 4, 7, 2।'),
      loc('Say them to yourself: four, seven, two.', 'मन में दोहराइए: चार, सात, दो।'),
      loc('The number is 472. Pick the choice that shows 472.', 'संख्या 472 है। जो विकल्प 472 दिखाए, उसे चुनिए।'),
    ]),
    candidate(QUESTION_RECALL, '8 1 5 3', loc('8153', '8153'), [
      loc('Look at the digits in order: 8, 1, 5, 3.', 'अंकों को क्रम से देखिए: 8, 1, 5, 3।'),
      loc('Say them to yourself: eight, one, five, three.', 'मन में दोहराइए: आठ, एक, पाँच, तीन।'),
      loc('The number is 8153. Pick 8153.', 'संख्या 8153 है। 8153 चुनिए।'),
    ]),
  ],
  'tile-count': [
    candidate(HOW_MANY, '⭐ ⭐ ⭐ ⭐', loc('4', '4'), [
      loc('Count the stars one by one: 1, 2, 3, 4.', 'तारों को एक-एक कर गिनिए: 1, 2, 3, 4।'),
      loc('The last number you counted is 4.', 'अंत में जो संख्या आई, वह 4 है।'),
      loc('Tap 4.', '4 दबाइए।'),
    ]),
    candidate(HOW_MANY, '🪔 🪔 🪔 🪔 🪔 🪔', loc('6', '6'), [
      loc('Count the lamps one by one: 1, 2, 3, 4, 5, 6.', 'दीयों को एक-एक कर गिनिए: 1, 2, 3, 4, 5, 6।'),
      loc('The last number you counted is 6.', 'अंत में जो संख्या आई, वह 6 है।'),
      loc('Tap 6.', '6 दबाइए।'),
    ]),
  ],
  'quick-maths': [
    candidate(loc('What is 7 + 5?', '7 + 5 कितना है?'), undefined, loc('12', '12'), [
      loc('Start at 7.', '7 से शुरू कीजिए।'),
      loc('Count 5 more: 8, 9, 10, 11, 12.', '5 और गिनिए: 8, 9, 10, 11, 12।'),
      loc('The answer is 12.', 'जवाब 12 है।'),
    ]),
    candidate(loc('What is 9 + 6?', '9 + 6 कितना है?'), undefined, loc('15', '15'), [
      loc('Start at 9.', '9 से शुरू कीजिए।'),
      loc('Count 6 more: 10, 11, 12, 13, 14, 15.', '6 और गिनिए: 10, 11, 12, 13, 14, 15।'),
      loc('The answer is 15.', 'जवाब 15 है।'),
    ]),
    candidate(loc('What is 15 − 7?', '15 − 7 कितना है?'), undefined, loc('8', '8'), [
      loc('Start at 15 and count back 7: 14, 13, 12, 11, 10, 9, 8.', '15 से 7 पीछे गिनिए: 14, 13, 12, 11, 10, 9, 8।'),
      loc('The answer is 8.', 'जवाब 8 है।'),
    ]),
  ],
  'missing-number': [
    candidate(
      loc('3 + ? = 10. What is the missing number?', '3 + ? = 10। खाली जगह में कौन-सी संख्या आएगी?'),
      undefined,
      loc('7', '7'),
      [
        loc('The total is 10. One part is 3.', 'कुल 10 है। एक हिस्सा 3 है।'),
        loc('Subtract: 10 − 3 = 7.', 'घटाइए: 10 − 3 = 7।'),
        loc('The missing number is 7.', 'खाली जगह में 7 आएगा।'),
      ],
    ),
    candidate(
      loc('8 + ? = 15. What is the missing number?', '8 + ? = 15। खाली जगह में कौन-सी संख्या आएगी?'),
      undefined,
      loc('7', '7'),
      [
        loc('The total is 15. One part is 8.', 'कुल 15 है। एक हिस्सा 8 है।'),
        loc('Subtract: 15 − 8 = 7.', 'घटाइए: 15 − 8 = 7।'),
        loc('The missing number is 7.', 'खाली जगह में 7 आएगा।'),
      ],
    ),
  ],
  'number-series': [
    candidate(WHAT_NEXT_NUMBER, '2   5   8   11   ?', loc('14', '14'), [
      loc('Look at the gaps: 2 to 5 is +3, 5 to 8 is +3, 8 to 11 is +3.', 'अंतर देखिए: 2 से 5 तक +3, 5 से 8 तक +3, 8 से 11 तक +3।'),
      loc('The rule is: add 3 each time.', 'नियम है: हर बार 3 जोड़िए।'),
      loc('11 + 3 = 14. The next number is 14.', '11 + 3 = 14। अगली संख्या 14 है।'),
    ]),
    candidate(WHAT_NEXT_NUMBER, '20   17   14   11   ?', loc('8', '8'), [
      loc('Look at the gaps: 20 to 17 is −3, 17 to 14 is −3, 14 to 11 is −3.', 'अंतर देखिए: 20 से 17 तक −3, 17 से 14 तक −3, 14 से 11 तक −3।'),
      loc('The rule is: subtract 3 each time.', 'नियम है: हर बार 3 घटाइए।'),
      loc('11 − 3 = 8. The next number is 8.', '11 − 3 = 8। अगली संख्या 8 है।'),
    ]),
  ],
  'symbol-pattern': [
    candidate(WHAT_NEXT, '🍎  🌼  🍎  🌼  ?', loc('🍎', '🍎'), [
      loc('The pictures repeat in pairs: apple, flower, apple, flower.', 'तस्वीरें दो-दो में दोहराती हैं: सेब, फूल, सेब, फूल।'),
      loc('After the flower comes the apple again.', 'फूल के बाद फिर सेब आता है।'),
      loc('Pick the apple 🍎.', 'सेब 🍎 चुनिए।'),
    ]),
    candidate(WHAT_NEXT, '⭐  ⭐  🌙  ⭐  ⭐  ?', loc('🌙', '🌙'), [
      loc('The pattern is: two stars, then one moon.', 'क्रम है: दो तारे, फिर एक चाँद।'),
      loc('Two stars came again, so the moon comes next.', 'फिर दो तारे आए, इसलिए अब चाँद आएगा।'),
      loc('Pick the moon 🌙.', 'चाँद 🌙 चुनिए।'),
    ]),
  ],
  opposites: [
    candidate(
      loc('Which word is the opposite of “big”?', '“big” का उल्टा शब्द कौन-सा है?'),
      'big',
      loc('small', 'छोटा'),
      [
        loc('“Big” means large.', '“Big” का मतलब बड़ा है।'),
        loc('The opposite means little: “small”.', 'उल्टा शब्द है छोटा: “small”।'),
        loc('Pick “small”.', '“small” चुनिए।'),
      ],
    ),
    candidate(
      loc('Which word is the opposite of “hot”?', '“hot” का उल्टा शब्द कौन-सा है?'),
      'hot',
      loc('cold', 'ठंडा'),
      [
        loc('“Hot” means warm.', '“Hot” का मतलब गरम है।'),
        loc('The opposite means not warm: “cold”.', 'उल्टा शब्द है ठंडा: “cold”।'),
        loc('Pick “cold”.', '“cold” चुनिए।'),
      ],
    ),
    candidate(
      loc('Which word is the opposite of “day”?', '“day” का उल्टा शब्द कौन-सा है?'),
      'day',
      loc('night', 'रात'),
      [
        loc('“Day” is the light part of the day.', '“Day” दिन का उजला समय है।'),
        loc('The opposite is “night”.', 'उल्टा शब्द है “night”।'),
        loc('Pick “night”.', '“night” चुनिए।'),
      ],
    ),
  ],
  'odd-emoji': [
    candidate(ODD_ONE, '🍎   🍎   🐘   🍎', loc('Third', 'तीसरा'), [
      loc('Three pictures are apples. One picture is an elephant.', 'तीन तस्वीरें सेब हैं। एक तस्वीर हाथी है।'),
      loc('The elephant is in the third place.', 'हाथी तीसरी जगह पर है।'),
      loc('Tap Third.', 'तीसरा दबाइए।'),
    ]),
    candidate(ODD_ONE, '🌼   🌼   🌼   🚲', loc('Fourth', 'चौथा'), [
      loc('Three pictures are flowers. One picture is a bicycle.', 'तीन तस्वीरें फूल हैं। एक तस्वीर साइकिल है।'),
      loc('The bicycle is in the fourth place.', 'साइकिल चौथी जगह पर है।'),
      loc('Tap Fourth.', 'चौथा दबाइए।'),
    ]),
  ],
  'mirror-shape': [
    candidate(MIRROR_ROW, '◀ ▶ ▲', loc('▶ ◀ ▲', '▶ ◀ ▲'), [
      loc('Flip the row from left to right.', 'पंक्ति को बाएँ से दाएँ पलटिए।'),
      loc('◀ becomes ▶, ▶ becomes ◀, and ▲ stays ▲.', '◀ से ▶ बनता है, ▶ से ◀ बनता है, और ▲ वैसा ही रहता है।'),
      loc('The mirror row is ▶ ◀ ▲.', 'पलटी पंक्ति ▶ ◀ ▲ है।'),
    ]),
    candidate(MIRROR_ROW, '▶ ▲ ◀ ▼', loc('◀ ▲ ▶ ▼', '◀ ▲ ▶ ▼'), [
      loc('Flip the row from left to right.', 'पंक्ति को बाएँ से दाएँ पलटिए।'),
      loc('▶ becomes ◀, ▲ stays ▲, ◀ becomes ▶, and ▼ stays ▼.', '▶ से ◀ बनता है, ▲ वैसा ही रहता है, ◀ से ▶ बनता है, और ▼ वैसा ही रहता है।'),
      loc('The mirror row is ◀ ▲ ▶ ▼.', 'पलटी पंक्ति ◀ ▲ ▶ ▼ है।'),
    ]),
  ],
  'listen-maths': [
    candidate(loc('What is 6 plus 4?', '6 और 4 का जोड़ कितना है?'), undefined, loc('10', '10'), [
      loc('Listen to the question: 6 plus 4.', 'सवाल सुनिए: 6 और 4।'),
      loc('Count on from 6: 7, 8, 9, 10.', '6 से आगे गिनिए: 7, 8, 9, 10।'),
      loc('The answer is 10.', 'जवाब 10 है।'),
    ]),
    candidate(loc('What is 9 plus 5?', '9 और 5 का जोड़ कितना है?'), undefined, loc('14', '14'), [
      loc('Listen to the question: 9 plus 5.', 'सवाल सुनिए: 9 और 5।'),
      loc('Count on from 9: 10, 11, 12, 13, 14.', '9 से आगे गिनिए: 10, 11, 12, 13, 14।'),
      loc('The answer is 14.', 'जवाब 14 है।'),
    ]),
    candidate(loc('What is 12 minus 4?', '12 में से 4 घटाने पर कितना बचेगा?'), undefined, loc('8', '8'), [
      loc('Listen to the question: 12 minus 4.', 'सवाल सुनिए: 12 में से 4।'),
      loc('Count back from 12: 11, 10, 9, 8.', '12 से पीछे गिनिए: 11, 10, 9, 8।'),
      loc('The answer is 8.', 'जवाब 8 है।'),
    ]),
  ],
};

function signature(prompt: Localized, display: string | undefined, answer: Localized): string {
  return `${prompt.en}|${display ?? ''}|${answer.en.trim()}`;
}

/**
 * Example for the type of `actual`. The example never matches the question
 * on screen (same prompt, pictures and answer).
 */
export function exampleForBankType(typeId: BankTypeId, actual: ChoiceRound): QuestionExample | null {
  const list = EXAMPLES[typeId];
  if (!list || list.length === 0) return null;
  const actualAnswer = actual.options[actual.correctIndex]?.label ?? loc('', '');
  const actualSig = signature(actual.prompt, actual.display, actualAnswer);
  const chosen =
    list.find((c) => signature(c.prompt, c.display, c.answer) !== actualSig) ?? list[0]!;
  return { typeId, ...chosen };
}

/** True when the example is the same visible question as the actual question. */
export function exampleMatchesActual(example: QuestionExample, actual: ChoiceRound): boolean {
  const actualAnswer = actual.options[actual.correctIndex]?.label ?? loc('', '');
  return signature(example.prompt, example.display, example.answer) ===
    signature(actual.prompt, actual.display, actualAnswer);
}
