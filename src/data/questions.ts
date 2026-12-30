export interface ReviewQuestion {
  /** קבוע. החזרות נשמרות לפיו, ולכן לא משנים אותו גם כשהנוסח או הסדר משתנים. */
  id: string;
  chapter: number;
  /** בדיקה עצמית בתחילת הפרק, או שאלת ראיון בסופו. */
  kind: 'self' | 'interview';
  title: string;
  /** מותר HTML, למשל <bdi>. */
  answer: string;
}

/** השאלות שמופיעות גם בפרק וגם בחזרה שבדף הבית. */
export const questions: ReviewQuestion[] = [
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
    title: 'מתי לא הייתם מוסיפים Hybrid Search?',
    answer:
      'כשהמדידה מראה שחיפוש אחד מספיק. חיפוש נוסף הוא עוד אינדקס לתחזק ועוד מקום לתקלות. בקורפוס קטן מאוד אפשר לפעמים לתת ל־LLM את כל המסמכים.',
  },
  {
    id: '31-rag-wrong-answer',
    chapter: 31,
    kind: 'interview',
    title: 'ה־RAG עונה לא נכון. איך תדעו אם הבעיה בחיפוש?',
    answer:
      'בודקים אם הקטע הנכון הגיע ל־Prompt. אם לא, הולכים אחורה: Recall אחרי ה־Reranker, אחרי המיזוג ובכל חיפוש. אם הגיע והתשובה שגויה, הבעיה ב־Prompt או במודל.',
  },
  {
    id: '31-reranker-latency',
    chapter: 31,
    kind: 'interview',
    title: 'ה־Reranker הוסיף 400 אלפיות שנייה. מה עושים?',
    answer:
      'קודם מודדים את <bdi>Recall@N</bdi> ומקטינים N אם אפשר. אחר כך Batch, קיצור קטעים, מודל קטן יותר, Quantization או GPU. אפשר גם לדלג על הדירוג בשאלות של קוד מדויק. אחרי כל שינוי מודדים איכות מחדש.',
  },
];
