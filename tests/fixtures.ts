/** Tạo các file Word mẫu với nhiều kiểu trình bày khác nhau để kiểm thử bộ nhận diện. Nội dung do dự án tự soạn. */
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, AlignmentType, LevelFormat, Tab, WidthType } from 'docx';
type R = string | { t: string; b?: boolean; u?: boolean; i?: boolean; c?: string; h?: string };
const run = (r: R) => { const o = typeof r === 'string' ? { t: r } : r; return new TextRun({ children: o.t.split(/(\t)/).filter((x) => x !== '').map((x) => (x === '\t' ? new Tab() : x)), bold: (o as any).b, italics: (o as any).i, underline: (o as any).u ? {} : undefined, color: (o as any).c, highlight: (o as any).h }); };
/** cú pháp gọn: **đậm** __gạch chân__ */
export const rich = (s: string): R[] => s.split(/(\*\*.+?\*\*|(?<!_)__[^_\s](?:[^_]*[^_\s])?__(?!_))/).filter(Boolean).map((x) => (x.startsWith('**') ? { t: x.slice(2, -2), b: true } : /^__[^_]/.test(x) ? { t: x.slice(2, -2), u: true } : x));
export const P = (...rs: R[]) => new Paragraph({ children: rs.flatMap((r) => (typeof r === 'string' ? rich(r) : [r])).map(run) });
export const T = (rows: (string | Paragraph[])[][]) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rows.map((r) => new TableRow({ children: r.map((c) => new TableCell({ children: typeof c === 'string' ? [P(c)] : c })) })) });
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
/** file WAV thật, tiếng bíp */
export const WAV = (sec = 3, hz = 440) => { const r = 8000, n = r * sec, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(r, 24); b.writeUInt32LE(r * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * hz * i) / r)), 44 + i * 2); return b; };
export const IMG = () => new Paragraph({ children: [new ImageRun({ type: 'png', data: PNG, transformation: { width: 80, height: 80 } })] });
export const make = async (children: any[], numbering?: any) => Buffer.from(await Packer.toBuffer(new Document({ numbering, sections: [{ children }] })));

/** Đề kiểu THPT: "Question n.", phương án 1/2/4 dòng, Reading có khoảng câu, bảng đáp án cuối file */
export const examKeywordWithKey = () => make([
  T([['SỞ GD&ĐT ĐÀ NẴNG', 'ĐỀ KIỂM TRA CUỐI HỌC KỲ I']]), P('Môn: TIẾNG ANH 12'), P('Thời gian làm bài: 50 phút'), P('Mã đề thi 101'),
  P('**Mark the letter A, B, C or D to indicate the word whose underlined part differs from the other three in pronunciation in each of the following questions.**'),
  P('**Question 1.** A. pl__a__ce\tB. l__a__te\tC. c__a__t\tD. m__a__ke'), P('**Question 2:** A. book__s__   B. pen__s__   C. cup__s__   D. hat__s__'),
  P('**Mark the letter A, B, C, or D to indicate the correct answer to each of the following questions.**'),
  P('**Question 3.** She ______ to school by bus every day.'), P('A. go\tB. goes\tC. going\tD. gone'),
  P('**Question 4.** If I ______ you, I would take a vitamin A. supplement.'), P('A. am\tB. was'), P('C. were\tD. be'),
  P('**Question 5.** The meeting starts at 7 A.M. ______ Monday.'), P('A. in'), P('B. on'), P('C. at'), P('D. by'),
  P('Mark the letter A, B, C, or D to indicate the underlined part that needs correction.'),
  P('**Question 6.** She __don’t__ like __to eat__ fish __because__ of its __smell__.'), P('A. don’t\tB. to eat\tC. because\tD. smell'),
  P('**Read the following passage and mark the letter A, B, C, or D to indicate the correct answer to each of the questions from 7 to 9.**'),
  P('**The Silent Library**'), P('In a small town by the sea, there is a library where nobody speaks. Visitors write short notes to one another instead of talking, and the notes are kept in glass jars near the door.'),
  P('Every winter the librarian reads some of these notes aloud at a festival. In 2019, more than 300 people came to listen. 1. This number surprised the town council.'),
  P('**Question 7.** What is the passage mainly about?'), P('A. A festival of music'), P('B. A library with an unusual rule'), P('C. A seaside hotel'), P('D. A town council'),
  P('**Question 8.** The word “**aloud**” in paragraph 2 is closest in meaning to ______.'), P('A. loudly enough to be heard\tB. silently'), P('C. angrily\tD. carefully'),
  P('**Question 9.** How many people came in 2019?'), P('A. fewer than 100\tB. exactly 200\tC. about 250\tD. over 300'),
  P('Mark the letter A, B, C, or D to indicate the correct arrangement of the sentences to make a meaningful exchange.'),
  P('**Question 10.**'), P('a. Minh: Yes, I’d love to.'), P('b. Lan: Would you like to join our club?'), P('c. Lan: Great! See you on Friday.'), P('A. a – b – c\tB. b – a – c\tC. c – a – b\tD. b – c – a'),
  P('------ THE END ------'), P('**ĐÁP ÁN**'),
  T([['1', '2', '3', '4', '5'], ['C', 'B', 'B', 'C', 'B'], ['6', '7', '8', '9', '10'], ['A', 'B', 'A', 'D', 'B']]),
]);

/** Đề đánh số 1,2,3 lại theo từng Exercise, đáp án rải trong bài (bản giáo viên) */
export const teacherWorksheet = () => make([
  P('**UNIT 1: SCHOOL LIFE**'), P('**PART I: THEORY**'), P('**1. Present simple**'), P('We use it for habits.'),
  P('**PART II: PRACTICE**'), P('**A. PHONETIC**'),
  P('**Exercise 1. Find the word whose main stress is different from others.**'), P('\t**1.**\tA. teacher\tB. pupil\tC. canteen\tD. lesson'), P('\t**2.**\tA. enjoy\tB. study\tC. agree\tD. begin'),
  T([['**homework**', '**library**', '**uniform**']]),
  P('**Exercise 2. Fill in each blank with a suitable word from the box.**'), P('**1.** I always do my **homework** before dinner.'), P('**2.** We borrow books from the **library** every week.'),
  P('**Exercise 3. Choose the best option A, B, C or D.**'), P('**1.** He is good ______ maths.'), P('A- at\tB. in\tC on\tD. for'), P('**2.**They ______ football now.'), P('A. play\tB. are playing\tC. plays\tD. played'),
  P('**Exercise 4. Choose the correct words.**'), P('**1.** You should tidy **up / away** your room.'),
  P('**Exercise 5. Choose the underlined words that need correction.**'), P('**1.** He __have__ two __brothers__ and __a sister__ in __the city__.'), P('      A          B          C        D'),
  P('**Exercise 6. Match the sentences in column A with the sentences in column B.**'),
  T([['**A**', '**B**'], [[P('**1.** How are you?'), P('**2.** Where do you live?'), P('**3.** Thank you.')], [P('**a.** You’re welcome.'), P('**b.** I’m fine.'), P('**c.** In Da Nang.')]]]), T([['1.b', '2.c', '3a.']]),
  P('**Exercise 7. Read the passage and write True or False next to the sentences.**'), P('Nam gets up at six every morning. He walks to school with his sister because their house is near the school gate.'), P('**1.** Nam gets up at seven.\t\tFalse'), P('**2.** Nam walks to school.\t\tTrue'), P('**3.** His house is far away.\t______'),
  P('**Exercise 8. Complete the conversation with the sentences from the box.**'), P('**A.** I’d love to.'), P('**B.** At seven o’clock.'), P('**C.** You’re welcome.'),
  T([['Hoa:', 'Would you like to see a film?'], ['Mai:', '**(1)** ______A______'], ['Hoa:', 'Great.'], ['Mai:', 'What time? **(2)** ____________']]),
  P('**Exercise 9. Rewrite the sentences.**'), P('**1.** She doesn’t type well. (at)'), P('→ **She isn’t** good at typing.'), P('**2.** It was a boring film. (such)'), P('→ It was such ____________'), P('**3.** They began learning English in 2020.'), P('→ They have learned English since 2020.'),
  P('**Exercise 10. Write a short paragraph about your school.**'), P('You can use these ideas: teachers, friends, activities.'),
]);

/** Đáp án bằng định dạng: tô nền / màu / gạch chân chữ cái; một câu mâu thuẫn */
export const formatMarked = (kind: 'hl' | 'color' | 'bold' | 'labelU') => make([
  P('BÀI KIỂM TRA 15 PHÚT'), P('Choose the best answer A, B, C or D.'),
  ...[['1', 'B'], ['2', 'D'], ['3', 'A'], ['4', 'C']].flatMap(([n, a]) => [P(`Câu ${n}: Sentence number ${n} has one ______ here.`), new Paragraph({ children: 'ABCD'.split('').flatMap((l) => { const on = l === a; const f: any = on && kind !== 'labelU' ? { b: kind === 'bold', c: kind === 'color' ? 'FF0000' : undefined, h: kind === 'hl' ? 'yellow' : undefined } : {}; return [run({ t: `${l}.`, b: kind !== 'bold', ...f, u: on && kind === 'labelU' }), run({ t: ` choice ${l}${n}`, ...f }), run('\t')]; }) })]),
]);

export const noAnswers = () => make([P('PRACTICE TEST 3'), P('Choose the best answer.'), P('1) The sun ______ in the east.'), P('(A) rises (B) rise (C) rising (D) rose'), P('2) Water ______ at 100 degrees.'), P('(A) boil (B) boils (C) boiling'), P('3) Birds can ______.'), P('a. fly'), P('b. flies'), P('c. flew'), P('d. flown')]);

/** Word tự đánh số câu hỏi và phương án */
export const autoNumbered = () => { const numbering = { config: [{ reference: 'q', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: 'Question %1.', alignment: AlignmentType.LEFT }] }, ...[1, 2, 3].map((i) => ({ reference: 'o' + i, levels: [{ level: 0, format: LevelFormat.UPPER_LETTER, text: '%1.', alignment: AlignmentType.LEFT }] }))] };
  const N = (ref: string, s: string) => new Paragraph({ numbering: { reference: ref, level: 0 }, children: rich(s).map(run) });
  return make([P('ENGLISH TEST 1'), P('Mark the letter A, B, C or D to indicate the correct answer.'), ...[1, 2, 3].flatMap((i) => [N('q', `Item ${i} is ______.`), ...['one', 'two', 'three', 'four'].map((w) => N('o' + i, `${w} ${i}`))]), P('ANSWER KEY'), P('1. A   2. D   3. B')], numbering); };

export const withImagesAndTables = () => make([P('ĐỀ ÔN TẬP SỐ 2'), P('Read the following sign and choose the correct answer to each of the questions from 1 to 2.'), IMG(), T([['Museum opening hours', ''], ['Monday – Friday', '8.00 – 17.00'], ['Saturday', '9.00 – 12.00']]), P('Visitors must not touch the objects in the museum. Please leave your bags at the front desk before you enter the rooms.'),
  P('Question 1. When does the museum close on Saturday?'), T([['A. 8.00', 'B. 9.00'], ['C. 12.00', 'D. 17.00']]), P('Đáp án: C'), P('Giải thích: Bảng giờ mở cửa ghi Saturday 9.00 – 12.00.'), P('Question 2. Where should you leave your bags?'), T([['A.', 'in the rooms', 'B.', 'at home'], ['C.', 'on the bus', 'D.', 'at the front desk']]), P('Đáp án: D'),
  P('Question 3. What does this picture show?'), IMG(), P('A. a square\tB. a cat\tC. a tree\tD. a car'), P('Answer: A')]);

export const multiCode = (code?: string) => make([P('ĐỀ THI THỬ'), P(code ? `Mã đề: ${code}` : 'Môn Tiếng Anh'), P('Choose the correct answer.'), ...[1, 2, 3, 4].flatMap((n) => [P(`Câu ${n}. Number ${n} is ______.`), P('A. a\tB. b\tC. c\tD. d')]), P('BẢNG ĐÁP ÁN'), T([['Câu', '101', '102'], ['1', 'A', 'D'], ['2', 'B', 'C'], ['3', 'C', 'B'], ['4', 'D', 'A']])]);

export const conflicting = () => make([P('TEST'), P('Choose the correct answer.'), ...[1, 2, 3].flatMap((n) => [P(`Question ${n}. Number ${n} is ______.`), P({ t: 'A. a', c: 'FF0000' }, '\tB. b\tC. c\tD. d')]), P('KEY'), P('1.A 2.B 3.A')]);
export const cloze = () => make([P('TEST 5'), P('Read the following advertisement and mark the letter A, B, C, or D to indicate the option that best fits each of the numbered blanks from 1 to 3.'), P('**JOIN OUR GREEN CLUB**'), P('Are you (1) ______ in nature? Our club plants trees (2) ______ weekend. Come and make a real (3) ______ to your city.'), P('(1) ______ is only the beginning of what we do together as a team.'), P('**Question 1.** A. interest\tB. interested\tC. interesting\tD. interestingly'), P('**Question 2.** A. every\tB. all\tC. most\tD. few'), P('**Question 3.** A. different\tB. differ\tC. difference\tD. differently'), P('ĐÁP ÁN'), P('Question 1. Chọn B'), P('Sau “are you” cần tính từ chỉ cảm xúc.'), P('Question 2: Đáp án A'), P('every weekend = mỗi cuối tuần.'), P('Question 3. C'),
  P('')]);

/** Đề đánh số liên tục qua nhiều dạng bài, có bảng True/False, hội thoại điền câu, viết câu từ gợi ý */
export const mixedContinuous = () => make([
  P('**PART IV. TEST**'),
  P('**Mark the letter A, B, C, or D on your answer sheet to indicate the word whose underlined part differs from the other three in pronunciation in each of the following questions.**'),
  P('**1. **\tA. l__a__ke \tB. h__a__ppy \tC. t__a__ble \tD. n__a__me'),
  P('**Mark the letter A, B, C, or D on your answer sheet to indicate the correct answer to each of the following questions.**'),
  P('**2.** Our class _________ a tree every spring. '), P('A. plant \tB. plants \tC. planting \tD. to plant '),
  P('**3.** They _________ here now and she _________ dinner. '), P('A. are \u2014 cook \t\tB. are \u2014 is cooking '), P('C. is \u2014 cooks \tD. be \u2014 cook'),
  P('**Fill in each blank with the correct word / phrase below. **'), T([['', ''], ['', '']]), T([['**river**', '**bridge**'], ['**garden**', '**market**']]),
  P('**4.** We cross the **bridge** to reach the school. '), P('**5.** Mum buys fish at the **market**** **on Sundays.'),
  P('**Choose the word or phrase among A, B, C or D that best fits the blank space in the following passage. **'), P('**Village Life**'),
  P('Life in the village is calm. People get up early and (6) _______ in the fields until noon. In the evening they (7) _______ stories by the river, and children listen to every word.'),
  P('**6.** \tA. work \tB. works \tC worked \tD. working '), P('**7. **\tA. say \tB. tell \tC. speak \tD. talk '),
  P('**Read the passage, and choose the correct answer A, B, C or D for each question. **'), P('**A Small Garden**'), P('My uncle has a small garden behind his house. He grows beans, tomatoes and flowers there. On Saturdays he sells some of them to his neighbours and gives the rest away for free.'),
  P('**8.** Where is the garden?'), P('A. behind the house \tB. near a school'), P('C. in the city \tD. at the market'),
  P('**9.** All of these are grown EXCEPT ________. '), P('A. beans \t\tB. rice '), P('C. tomatoes \tD. flowers '),
  P('**Complete the conversation, using the sentences (A-D) given. There is one sentence that you do not need.**'), P(' \t**A.** I help my mum cook. '), P('**B.** Because it is relaxing. '), P('**C.** I hate it. '), P('**D.** Nice to meet you.'),
  P('**Anna** \tWhat do you do at weekends? '), P('**Mai **\t**(10)** ________A_________. Sometimes I read. '), P('**Anna** \tWhy do you like cooking?'), P('**Mai **\t**(11)** _________B________ '),
  P('**Write complete sentences using the words / phrases given in their correct forms. You can add some more necessary words. **'),
  P('**12.** my father / often / wash / car / Sunday '), P('→ My father often washes his car on Sunday.'), P('**13.** we / visit / museum / last week'), P('→ \t'),
  P('**Decide whether the following statements are true (T) or false (F). **'),
  T([['**Statements**', '**True**', '**False**'], ['**14. **Mai likes cooking.', '✓', ''], ['**15. **Anna hates reading.', '', '✓'], ['**16. **They are sisters.', '', '']]),
  P('**--- THE END ---**'),
]);

/** Đề có hai phần nghe và một phần ngữ pháp */
export const listening = () => make([P('ĐỀ NGHE UNIT 1'), P('**PART 1. LISTENING**'), P('**Listen to the talk and choose the best answer A, B, C or D.**'), P('**Question 1.** Where does Lan live?'), P('A. Hue\tB. Da Nang\tC. Ha Noi\tD. Vinh'), P('**Question 2.** What does she like?'), P('A. tea\tB. milk\tC. coffee\tD. water'), P('**PART 2. LISTENING**'), P('**Listen and decide whether the statements are true (T) or false (F).**'), P('**Question 3.** Nam has a dog.\t\t______'), P('**PART 3. GRAMMAR**'), P('**Mark the letter A, B, C or D to indicate the correct answer.**'), P('**Question 4.** She ______ tired.'), P('A. is\tB. are\tC. am\tD. be'), P('ĐÁP ÁN'), P('1. B  2. A  3. T  4. A')]);
