/** Who was paid, or who paid, in the wording banks use. Most specific first. */
const PATTERNS: RegExp[] = [
  // "debited for Rs 60 on 06-Dec-26; GIFT GALLERY credited."
  /;\s*([^;]{2,60}?)\s+credited\b/i,
  // "debited for Rs 60 ... for payment to Zomato from UPI App."
  /\bpayment\s+to\s+([^,.;]{2,60}?)(?=\s+(?:from|on|via|ref|upi)\b|[,.;]|$)/i,
  // "will be debited ... towards Autopay for APPLE MEDIA, Create Mandate"
  /\btowards\s+(?:autopay\s+for\s+)?([^,.;]{2,60}?)(?=\s+(?:for|on|via|ref|upi)\b|[,.;]|$)/i,
  // "credited with Rs 500 on 02-Nov-26 from MUNISH KAPOOR. UPI:"
  /\bfrom\s+(?!your\b|a\/?c\b|acct?\b|account\b|upi\b|kotak|hdfc|icici|sbi\b|axis)([^,.;:]{2,60}?)(?=\s+(?:on|via|ref|upi)\b|[,.;:]|$)/i,
  /\b(?:paid|sent|transferred|trf)\s+to\s+([^,.;:]{2,60}?)(?=\s+(?:on|via|ref|upi)\b|[,.;:]|$)/i,
  /\bto\s+(?!your\b|a\/?c\b|acct?\b|account\b|block\b|mobile\b|\d)([a-z][^,.;:]{1,60}?)(?=\s+(?:on|via|ref|upi)\b|[,.;:]|$)/i,
  /\bat\s+(?!\d)([^,.;:]{2,60}?)(?=\s+(?:on|via|ref|avl)\b|[,.;:]|$)/i,
];
const BANK_MESSAGE = /\b(?:debited|credited|withdrawn|deposited|spent|a\/?c|acct|upi)\b/i;

const toReadableName = (name: string) =>
  name
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    // Bank messages shout. Short words stay as they are: they are often initials.
    .map((word) => (word.length > 3 && word === word.toUpperCase() ? word[0] + word.slice(1).toLowerCase() : word))
    .join(" ");

/** The other party in a bank message, or null when the text is the user's own note. */
export const getMerchant = (description?: string) => {
  if (!description || description.length < 25 || !BANK_MESSAGE.test(description)) return null;

  for (const pattern of PATTERNS) {
    const name = description.match(pattern)?.[1]?.trim();
    if (name && /[a-z]{2}/i.test(name) && !name.endsWith("..")) return toReadableName(name);
  }

  return null;
};

export const getTransactionTitle = (description?: string, fallback = "Transaction") => getMerchant(description) || description?.trim() || fallback;

type Categorized = { description?: string; category?: string; type?: string };

/** The category used most often for each shop or person, learned from saved transactions. */
export const learnCategories = (transactions: Categorized[]) => {
  const counts = new Map<string, Map<string, number>>();

  for (const { description, category, type } of transactions) {
    const merchant = type === "income" ? null : getMerchant(description)?.toLowerCase();
    if (!merchant || !category || category === "Other") continue;
    const byCategory = counts.get(merchant) || new Map<string, number>();
    byCategory.set(category, (byCategory.get(category) || 0) + 1);
    counts.set(merchant, byCategory);
  }

  return new Map([...counts].map(([merchant, byCategory]) => [merchant, [...byCategory].sort((left, right) => right[1] - left[1])[0][0]]));
};

export const suggestCategory = ({ description, category, type }: Categorized, learned: Map<string, string>) =>
  type === "income" || (category && category !== "Other") ? category : learned.get(getMerchant(description)?.toLowerCase() || "") || category;
