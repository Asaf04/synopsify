// UI strings for Hebrew and English. React wiring lives in components/I18n.jsx.

export const STRINGS = {
  he: {
    app_name: 'Synopsify',
    tagline: 'מדביקים תעתיקים של עדי נוסח – ומקבלים מהדורה סינופטית מיושרת מילה במילה.',
    ui_toggle: 'English',
    ui_toggle_aria: 'Switch the interface to English',
    skip_link: 'דילוג לתיבת התעתיקים',

    input_title: 'עדי הנוסח',
    input_hint: 'אפשר להדביק את מסמך העבודה כמו שהוא (קישורים ומספרי עמודים מסוננים). שם העד בשורה אחת, והטקסט בשורות שאחריה. העד הראשון הוא בסיס היישור. כותרת כמו "בבלי" לפני עדים קובעת את הקבוצה שלהם; "מקבילות" מניחה את מה שאחריה בצד.',
    bulk_placeholder: 'כ"י קאופמן\nמאימתי קורין את שמע בערבית…\n\nכ"י פרמא\nמאמתי קורין את שמע בערבים…',
    bulk_apply: 'פיצול לעדים',
    example_btn: 'טעינת דוגמה',
    clear_btn: 'ניקוי',
    mode_bulk: 'הדבקה מרוכזת',
    mode_cards: 'עדים ({n})',
    witness_name: 'שם העד',
    witness_siglum: 'סימן',
    witness_group: 'קבוצה',
    witness_base: 'בסיס',
    witness_text: 'תעתיק',
    witness_remove: 'הסרת העד {name}',
    witness_up: 'הזזה למעלה',
    add_witness: 'הוספת עד',
    new_witness: 'עד חדש',
    parallels_title: 'מקבילות (לא מיושרות)',
    skipped_labels: '{n} שורות כותרת בלי טקסט אחריהן לא נכללו:',
    title_label: 'כותרת המהדורה',
    title_placeholder: 'למשל: תוספתא ברכות א, א–ד',

    building: 'מיישר…',
    tab_words: 'סינופסיס מילים',
    tab_units: 'לפי יחידות',
    tab_variants: 'חילופי נוסח',
    tab_sources: 'תעתיקים',
    stats: '{w} עדים · {n} משבצות · {u} יחידות · {v} חילופים',
    row_num: "מס' משבצת",
    row_unit: 'יחידה',
    row_diff: 'עדים החורגים מ{base}',
    col_unit_no: "מס' יחידה",
    col_unit: 'יחידה',
    col_reading: 'נוסח אחר',
    col_witness: 'עד',
    col_text: 'טקסט',
    absent: 'חסר',
    compact: 'תצוגה צפופה',
    export_xlsx: 'הורדה כ-Excel',
    exported: 'קובץ ה-Excel ירד למחשב',
    edit_hint: 'לחיצה על מספר משבצת מוסיפה או מסירה גבול יחידה אחריה. לחיצה על מילה בוחרת אותה, והחצים מזיזים אותה למשבצת ריקה סמוכה.',
    move_prev: 'הזזה למשבצת הקודמת',
    move_next: 'הזזה למשבצת הבאה',
    reset_edits: 'יישור מחדש (ביטול שינויים ידניים)',
    legend: 'מקרא',
    legend_variant: 'נוסח השונה מהבסיס (בהשוואה מתעלמים מ־[ ] ( ) ? . ומקיצור בגרש התואם את תחילת המילה)',
    legend_absent: 'המילה אינה בעד הזה',
    legend_lacuna: 'קטע פגום כפי שבתעתיק (<...>, ..)',
    legend_sigla: 'סימני העדים',
    empty_state: 'המהדורה הסינופטית תופיע כאן.',
    empty_hint: 'הדביקו לפחות שני עדים, או טענו את הדוגמה.',
    need_two: 'צריך לפחות שני עדים כדי ליישר.',
    problem: 'שורת העד {name} אינה משחזרת את התעתיק במדויק – זו תקלה, אשמח לדיווח.',
    notice_auto: 'היישור והחלוקה ליחידות נעשו אוטומטית. כדאי לעבור עליהם, בעיקר במקומות של שינויי סדר.',

    footer_bug_title: 'מצאתם תקלה?',
    footer_bug_text: 'אם עדים יושרו באופן שגוי או שמשהו אינו פועל כמצופה, אשמח לשמוע. צירוף התעתיקים יעזור מאוד באיתור הבעיה.',
    footer_bug_action: 'דיווח על תקלה',
    footer_bug_subject: 'Synopsify – דיווח על תקלה',
    footer_bug_body: 'התעתיקים:\n\nמה השתבש:\n',
    footer_dh_title: 'שיתופי פעולה במדעי הרוח הדיגיטליים',
    footer_dh_text: 'מכירים פרויקט במדעי הרוח הדיגיטליים שזקוק לזוג ידיים נוסף? אשמח לשמוע עליו ולבחון כיצד אוכל לתרום.',
    footer_dh_action: 'צרו קשר',
    footer_dh_subject: 'שיתוף פעולה במדעי הרוח הדיגיטליים',
    footer_author: 'אסף יהלום',
    contact_gmail: 'כתיבה ב-Gmail',
    contact_outlook: 'כתיבה ב-Outlook.com',
    contact_default: 'פתיחה בתוכנת הדואר שלי',
    contact_copy: 'העתקת כתובת הדוא"ל',
    contact_copied: 'הכתובת הועתקה',
  },

  en: {
    app_name: 'Synopsify',
    tagline: 'Paste transcriptions of textual witnesses – get a synoptic edition aligned word by word.',
    ui_toggle: 'עברית',
    ui_toggle_aria: 'Switch the interface to Hebrew',
    skip_link: 'Skip to the transcriptions',

    input_title: 'Witnesses',
    input_hint: 'You can paste your working document as is (links and page numbers are filtered out). The witness name on one line, its text on the following lines. The first witness is the base of the alignment. A heading such as "בבלי" before witnesses sets their group; "מקבילות" sets what follows aside.',
    bulk_placeholder: 'Kaufmann A 50\nמאימתי קורין את שמע בערבית…\n\nParma 3173\nמאמתי קורין את שמע בערבים…',
    bulk_apply: 'Split into witnesses',
    example_btn: 'Load example',
    clear_btn: 'Clear',
    mode_bulk: 'Paste all',
    mode_cards: 'Witnesses ({n})',
    witness_name: 'Witness',
    witness_siglum: 'Siglum',
    witness_group: 'Group',
    witness_base: 'Base',
    witness_text: 'Transcription',
    witness_remove: 'Remove witness {name}',
    witness_up: 'Move up',
    add_witness: 'Add witness',
    new_witness: 'New witness',
    parallels_title: 'Parallels (not aligned)',
    skipped_labels: '{n} label lines with no text after them were left out:',
    title_label: 'Edition title',
    title_placeholder: 'e.g. Tosefta Berakhot 1:1–4',

    building: 'Aligning…',
    tab_words: 'Word synopsis',
    tab_units: 'By unit',
    tab_variants: 'Variants',
    tab_sources: 'Transcriptions',
    stats: '{w} witnesses · {n} slots · {u} units · {v} variants',
    row_num: 'Slot',
    row_unit: 'Unit',
    row_diff: 'Deviating from {base}',
    col_unit_no: 'Slot',
    col_unit: 'Unit',
    col_reading: 'Variant',
    col_witness: 'Witness',
    col_text: 'Text',
    absent: 'absent',
    compact: 'Compact',
    export_xlsx: 'Download Excel',
    exported: 'Excel file downloaded',
    edit_hint: 'Click a slot number to add or remove a unit boundary after it. Click a word to select it; the arrows move it into an adjacent empty slot.',
    move_prev: 'Move to the previous slot',
    move_next: 'Move to the next slot',
    reset_edits: 'Re-align (discard manual edits)',
    legend: 'Legend',
    legend_variant: 'Reading differs from the base ([ ] ( ) ? . and geresh abbreviations matching the word start are ignored)',
    legend_absent: 'Word absent from this witness',
    legend_lacuna: 'Damaged text as transcribed (<...>, ..)',
    legend_sigla: 'Sigla',
    empty_state: 'The synoptic edition will appear here.',
    empty_hint: 'Paste at least two witnesses, or load the example.',
    need_two: 'At least two witnesses are needed to align.',
    problem: 'The row of {name} does not reproduce its transcription exactly – this is a bug; please report it.',
    notice_auto: 'Alignment and units were made automatically. Check them, especially where the word order differs.',

    footer_bug_title: 'Found a bug?',
    footer_bug_text: 'If witnesses were aligned incorrectly or something isn’t working as expected, I’d be grateful to hear about it. Including the transcriptions helps a great deal.',
    footer_bug_action: 'Report an issue',
    footer_bug_subject: 'Synopsify – bug report',
    footer_bug_body: 'Transcriptions:\n\nWhat went wrong:\n',
    footer_dh_title: 'Collaborations in Digital Humanities',
    footer_dh_text: 'Know of a Digital Humanities project that could use another pair of hands? I’d be glad to hear about it and explore how I might contribute.',
    footer_dh_action: 'Get in touch',
    footer_dh_subject: 'Digital Humanities collaboration',
    footer_author: 'Asaf Yahalom',
    contact_gmail: 'Write in Gmail',
    contact_outlook: 'Write in Outlook.com',
    contact_default: 'Open my email app',
    contact_copy: 'Copy email address',
    contact_copied: 'Address copied',
  },
};

export const LANGS = ['he', 'en'];
const KEY = 'ui-lang';

export function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'he' || saved === 'en') return saved;
  } catch { /* storage unavailable */ }
  return 'he';
}

export function storeLang(lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* ignore */ }
}

export function dirOf(lang) {
  return lang === 'he' ? 'rtl' : 'ltr';
}

/** Look up a key for a language, interpolating {var}s. Falls back to Hebrew, then the key. */
export function translate(lang, key, vars) {
  const s = STRINGS[lang]?.[key] ?? STRINGS.he[key] ?? key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
}
