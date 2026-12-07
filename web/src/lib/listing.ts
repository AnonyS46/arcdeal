// How a deal is listed on the job board: category, experience level and skills.
// The contract stores the category and level as small numbers and refuses any at or past
// CATEGORY_COUNT / LEVEL_COUNT, so the order of these lists must never change.
// Add a category only at the end, and raise CATEGORY_COUNT in the contract first.

export const CATEGORIES = [
  { en: "Development & IT", vi: "Lập trình & IT" },
  { en: "Design & Creative", vi: "Thiết kế & Sáng tạo" },
  { en: "Writing & Translation", vi: "Viết & Dịch thuật" },
  { en: "Sales & Marketing", vi: "Bán hàng & Marketing" },
  { en: "Admin & Support", vi: "Hành chính & Hỗ trợ" },
  { en: "Video & Audio", vi: "Video & Âm thanh" },
  { en: "Data & AI", vi: "Dữ liệu & AI" },
  { en: "Web3 & Smart contracts", vi: "Web3 & Hợp đồng thông minh" },
  { en: "Finance & Accounting", vi: "Tài chính & Kế toán" },
  { en: "Legal", vi: "Pháp lý" },
  { en: "Engineering & Architecture", vi: "Kỹ thuật & Kiến trúc" },
  { en: "Other", vi: "Khác" },
] as const;

export const LEVELS = [
  { en: "Entry", vi: "Mới vào nghề", hint: { en: "Clear task, new freelancers welcome", vi: "Việc rõ ràng, chào đón người mới" } },
  { en: "Intermediate", vi: "Có kinh nghiệm", hint: { en: "Some experience in this kind of work", vi: "Đã từng làm việc tương tự" } },
  { en: "Expert", vi: "Chuyên gia", hint: { en: "Deep experience, complex work", vi: "Kinh nghiệm sâu, việc phức tạp" } },
] as const;

/** Bytes the contract allows for the skills text (MAX_SKILLS_BYTES). */
export const MAX_SKILLS_BYTES = 300;
export const MAX_SKILLS = 10;

/** "Figma, react ,  UI" → ["Figma", "react", "UI"], without duplicates (case ignored). */
export function parseSkills(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(",")) {
    const s = raw.trim().replace(/\s+/g, " ");
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

export function categoryName(i: number, lang: "en" | "vi") {
  return (CATEGORIES[i] ?? CATEGORIES[CATEGORIES.length - 1])[lang];
}

export function levelName(i: number, lang: "en" | "vi") {
  return (LEVELS[i] ?? LEVELS[0])[lang];
}
