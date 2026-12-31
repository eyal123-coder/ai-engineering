interface Base {
  /** קבוע. החזרות נשמרות לפיו, ולכן לא משנים אותו גם כשהנוסח או הסדר משתנים. */
  id: string;
  chapter: number;
  title: string;
}

/** שאלה מהבדיקה העצמית שבתחילת הפרק. */
export interface SelfQuestion extends Base {
  kind: 'self';
  /** מותר HTML, למשל <bdi>. */
  answer: string;
}

/**
 * נקודה בתשובה, ועל מה היא נשענת. הקורא רואה את זה לידה:
 * source: יש מקור ישיר, וקראנו את החלק שתומך בטענה. computed: חישוב, עם בדיקה.
 * judgement: שיקול הנדסי, בלי מקור ישיר.
 */
export type Point = { text: string } & (
  | { source: { name: string; url: string } }
  | { computed: true }
  | { judgement: true }
);

/** שאלת ראיון. בכל הטקסטים מותר HTML, חוץ מ-title. */
export interface InterviewQuestion extends Base {
  kind: 'interview';
  level: 'junior' | 'advanced';
  /** המצב שבו נשאלת השאלה. */
  scenario: string;
  /** כיוון מחשבה, בלי התשובה. */
  hint: string;
  /** מה תשובה טובה כוללת. */
  points: Point[];
  mistake: string;
  followUp: string;
  /** שאלה על פשרה בין חלופות. לפחות אחת בכל פרק. */
  tradeoff?: boolean;
  /** מופיעה בפרק, אבל לא בחזרה שבדף הבית. */
  chapterOnly?: boolean;
}

export type Question = SelfQuestion | InterviewQuestion;

/** המצבים והמספרים בשאלות הראיון הומצאו. */
export const questions: Question[] = [
  {
    id: '31-bm25-cosine-scale',
    chapter: 31,
    kind: 'self',
    title: 'למה לא מחברים ציון BM25 עם Cosine Similarity?',
    answer:
      'הם לא באותה סקאלה. ציון BM25 אינו חסום מלמעלה ותלוי בקורפוס ובשאלה, ו־Cosine נמצא בין <bdi dir="ltr">−1</bdi> ל־1. בחיבור פשוט BM25 בדרך כלל ישתלט.',
  },
  {
    id: '31-cross-encoder-cost',
    chapter: 31,
    kind: 'self',
    title: 'למה לא מריצים Cross-Encoder על כל המסמכים?',
    answer:
      'הוא קורא את השאלה והמסמך יחד, ולכן אי אפשר לחשב מראש. כל שאלה דורשת הרצת מודל אחת לכל מסמך.',
  },
  {
    id: '31-recall-ceiling',
    chapter: 31,
    kind: 'self',
    title: 'ה־Recall לפני ה־Reranker הוא 0.7. מה התקרה אחריו?',
    answer:
      '0.7. ה־Reranker משנה סדר, אבל לא יכול להחזיר מסמך שלא הגיע אליו.',
  },
  {
    id: '31-when-not-hybrid',
    chapter: 31,
    kind: 'interview',
    level: 'junior',
    tradeoff: true,
    scenario:
      'לחברה יש 300 מסמכי נהלים. חיפוש וקטורי לבדו מגיע ל־<bdi>Recall@5</bdi> של 0.96 על 100 שאלות בדיקה, ולכל שאלה מסמך נכון אחד. עמית מציע להוסיף BM25 ו־RRF.',
    title: 'הייתם מוסיפים Hybrid Search? ומתי לא?',
    hint: 'כמה שאלות עוד נכשלות, ומה יעלה לתקן אותן?',
    points: [
      {
        text: 'מתחילים במה שנכשל: 4 שאלות מתוך 100. זה מעט, ולכן קוראים אותן אחת־אחת ובודקים אם חיפוש מילולי היה מוצא את המסמך.',
        judgement: true,
      },
      {
        text: 'אומרים מה המחיר: עוד אינדקס לתחזק, עוד מקום לתקלות, ולפעמים גם זמן תגובה ארוך יותר.',
        judgement: true,
      },
      {
        text: 'מחליטים: אם הכישלונות הם קודים ושמות מדויקים, מוסיפים ומודדים שוב. אם גם חיפוש מילולי לא היה מוצא אותם, מחפשים סיבה אחרת, למשל חלוקה לקטעים.',
        judgement: true,
      },
      {
        text: 'מציעים חלופה: מאגר קטן מאוד אפשר לפעמים לתת ל־LLM בשלמותו. בודקים אם הוא נכנס, כמה עולה כל שאלה ומה איכות התשובות.',
        source: {
          name: 'Anthropic, על מאגרים של עד 200,000 Tokens',
          url: 'https://www.anthropic.com/news/contextual-retrieval',
        },
      },
    ],
    mistake: 'להוסיף רכיבים כי כך מקובל, בלי להראות אילו שאלות הם מתקנים.',
    followUp: 'איזה נתון היה משנה את דעתכם?',
  },
  {
    id: '31-rag-wrong-answer',
    chapter: 31,
    kind: 'interview',
    level: 'junior',
    scenario:
      'עובדת שאלה את העוזר הפנימי כמה ימי חופשה עוברים לשנה הבאה, וקיבלה מספר שגוי. הנוהל הנכון נמצא במאגר.',
    title: 'ה־RAG עונה לא נכון. איך תדעו אם הבעיה בחיפוש?',
    hint: 'מה בדיוק קיבל המודל לפני שענה?',
    points: [
      {
        text: 'מסתכלים קודם ב־Prompt שנשלח: האם הקטע הנכון נמצא בו?',
        judgement: true,
      },
      {
        text: 'אם לא, הולכים אחורה: אולי הוא דורג נמוך מדי, או נשלף ונפל לפני שהרכיבו את ה־Prompt.',
        source: {
          name: 'שבע נקודות כשל ב־RAG, סעיף 5, נקודות FP2 ו־FP3',
          url: 'https://arxiv.org/html/2401.05856v1#S5',
        },
      },
      {
        text: 'אם אף חיפוש לא מצא אותו, בודקים גם את סינון ההרשאות ואת החלוקה לקטעים.',
        judgement: true,
      },
      {
        text: 'אם הקטע כן ב־Prompt, בודקים את ה־Prompt ואת המודל, וגם מה נשלף לצידו. מידע סותר, למשל נוהל ישן, יכול להכשיל את המודל.',
        source: {
          name: 'שבע נקודות כשל ב־RAG, סעיף 5, נקודה FP4',
          url: 'https://arxiv.org/html/2401.05856v1#S5',
        },
      },
      {
        text: 'מוסיפים את השאלה לסט הבדיקה, כדי שהתקלה לא תחזור בלי שנשים לב.',
        judgement: true,
      },
    ],
    mistake: 'לשנות את ה־Prompt או להחליף מודל לפני שבודקים מה נשלף.',
    followUp: 'במאגר יש שתי גרסאות של אותו נוהל. איך תוודאו שהתשובה מגיעה מהעדכנית?',
  },
  {
    id: '31-reranker-latency',
    chapter: 31,
    kind: 'interview',
    level: 'advanced',
    tradeoff: true,
    scenario:
      'המערכת צריכה לענות בתוך חצי שנייה. הוספתם Reranker על 100 מועמדים, האיכות עלתה, ועכשיו התשובה מגיעה מאוחר מדי.',
    title: 'ה־Reranker הוסיף 400 אלפיות שנייה. מה עושים?',
    hint: 'לפני שמקטינים משהו: מה צריך למדוד כדי לדעת שהאיכות לא תיפגע?',
    points: [
      {
        text: 'מודדים <bdi>Recall@N</bdi> ואת האיכות הסופית לכמה ערכים של N. אם <bdi>Recall@50</bdi> כמעט שווה ל־<bdi>Recall@100</bdi>, מנסים לדרג חצי מהמועמדים.',
        source: {
          name: 'Elastic, על מספר המועמדים שכדאי לדרג',
          url: 'https://www.elastic.co/search-labs/blog/elastic-semantic-reranker-part-3',
        },
      },
      {
        text: 'בוחרים מודל קטן יותר, ובודקים כמה איכות הוא עולה.',
        source: {
          name: 'Sentence Transformers, מהירות ואיכות לפי מודל',
          url: 'https://www.sbert.net/docs/cross_encoder/pretrained_models.html',
        },
      },
      {
        text: 'מזרזים את אותו מודל: <bdi>float16</bdi> ב־GPU, או Quantization ב־CPU.',
        source: {
          name: 'Sentence Transformers, המלצות לפי חומרה',
          url: 'https://sbert.net/docs/cross_encoder/usage/efficiency.html',
        },
      },
      {
        text: 'מקצרים את הקטעים, כי קלט קצר מתעבד מהר יותר.',
        source: {
          name: 'Salesforce, מדידות של BERT לפי אורך הקלט',
          url: 'https://www.salesforce.com/blog/benchmarking-tensorrt-inference-server/',
        },
      },
      {
        text: 'מדרגים ב־Batch ולא אחד־אחד. שוקלים גם לדלג על הדירוג בשאלות של קוד מדויק, אם המדידה מראה ש־BM25 כבר שם את המסמך ראשון.',
        judgement: true,
      },
      {
        text: 'מודדים זמן באחוזון 95 ולא רק בממוצע, כי הממוצע מסתיר שאלות איטיות.',
        source: {
          name: 'Google SRE, על אחוזונים',
          url: 'https://sre.google/sre-book/service-level-objectives/',
        },
      },
    ],
    mistake: 'להקטין את N בלי לבדוק כמה מסמכים נכונים נחתכים.',
    followUp: 'מה המשתמש מקבל כשה־Reranker נופל או חורג מהזמן?',
  },
  {
    id: '31-rrf-hurts',
    chapter: 31,
    kind: 'interview',
    level: 'advanced',
    chapterOnly: true,
    scenario:
      'בסט הבדיקה, חיפוש וקטורי לבדו נותן MRR של 0.80. אחרי מיזוג RRF עם BM25 המדד יורד ל־0.72.',
    title: 'למה RRF יכול להוריד את איכות החיפוש הטוב?',
    hint: 'איזה ציון מקבל מסמך בינוני שמופיע בשתי הרשימות?',
    points: [
      {
        text: 'ב־RRF הרגיל המשקל שווה גם כשרשימה אחת חלשה. במאמר אחד מ־2026, ‏RRF היה נמוך מחיפוש וקטורי לבדו ב־5 מתוך 7 מאגרים.',
        source: {
          name: 'The Fusion Tax, סעיף V-B',
          url: 'https://arxiv.org/abs/2610.30612',
        },
      },
      {
        text: 'מראים איך זה קורה: עם <bdi dir="ltr">k = 60</bdi>, מסמך בינוני במקום 10 בשתי הרשימות מקבל 0.0286, ומסמך מצוין במקום 1 ברשימה אחת מקבל 0.0164.',
        computed: true,
      },
      {
        text: 'מציעים פתרון ומודדים אותו: משקל נמוך יותר לרשימה החלשה, מיזוג לפי ציונים, או Reranker אחרי המיזוג. במאמר אף אחד מהם לא מנע את הנזק בכל השאלות.',
        source: {
          name: 'The Fusion Tax, סעיפים V-D, ‏V-H ו־VI-A',
          url: 'https://arxiv.org/abs/2610.30612',
        },
      },
      {
        text: 'זוכרים שלפעמים עדיף להישאר עם החיפוש הטוב לבדו.',
        judgement: true,
      },
      {
        text: 'מפרקים את המדד לפי סוג שאלה, כי חיפוש מילולי חזק בקודים ובשמות.',
        source: {
          name: 'Azure AI Search, על קודים ושמות',
          url: 'https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview',
        },
      },
    ],
    mistake: 'להניח ששני חיפושים תמיד טובים מאחד, ולא להשוות את המיזוג לכל חיפוש לבדו.',
    followUp: 'איך תבחרו משקל בלי להתאים אותו יותר מדי לסט הבדיקה?',
  },
  {
    id: '31-small-improvement',
    chapter: 31,
    kind: 'interview',
    level: 'advanced',
    tradeoff: true,
    chapterOnly: true,
    scenario:
      'מודל Embeddings חדש העלה את <bdi>Recall@5</bdi> מ־0.80 ל־0.82 על 200 שאלות, עם מסמך נכון אחד לכל שאלה. המעבר אליו דורש לחשב מחדש את כל הווקטורים.',
    title: 'איך תדעו אם השיפור אמיתי, והאם כדאי לעבור?',
    hint: 'כמה שאלות עומדות מאחורי ההפרש?',
    points: [
      {
        text: 'מתרגמים לשאלות: 0.02 מתוך 200 הוא הפרש נטו של 4 שאלות.',
        computed: true,
      },
      {
        text: 'משווים את שתי הגרסאות על אותן שאלות עם t-test מזווג או עם Permutation Test. המאמר ממליץ על שניהם, ומציע להפסיק להשתמש ב־bootstrap-shift, ב־Wilcoxon וב־Sign Test.',
        source: {
          name: 'השוואת מבחנים בחיפוש, סעיפים 1.2 ו־5',
          url: 'https://arxiv.org/html/1905.11096#S5',
        },
      },
      {
        text: 'סופרים כמה שאלות השתפרו וכמה נפגעו. כשמעט שאלות השתנו, גם המבחנים האלה יכולים לחלוק: 4 שהשתפרו ו־0 שנפגעו נותנות <bdi dir="ltr">p = 0.045</bdi> ב־t-test ו־<bdi dir="ltr">p = 0.125</bdi> ב־Permutation Test.',
        computed: true,
      },
      {
        text: 'שוקלים מול המחיר: חישוב מחדש, זמן מעבר וסיכון. גם שיפור אמיתי לא תמיד מצדיק אותו.',
        judgement: true,
      },
    ],
    mistake: 'להסתכל רק על הממוצע, בלי לבדוק כמה שאלות עומדות מאחוריו.',
    followUp: 'ההבדל לא מובהק. מה עושים עכשיו?',
  },
];

/** השאלות שחוזרות בדף הבית. */
export const reviewQuestions = questions.filter((question) => question.kind === 'self' || !question.chapterOnly);

/** אותן מילים כמו רמת הפרק. */
export const levelNames = { junior: 'ג׳וניור', advanced: 'יתרון' };
