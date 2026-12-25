export type ParsedSmsTransaction = {
  amount: number;
  category: string;
  description: string;
  duplicateKey?: string;
  rawMessage: string;
  senderId?: string;
  source: "manual-paste" | "sms-auto";
  transactionDate: string;
  type: "expense" | "income";
};

type SmsTransactionType = ParsedSmsTransaction["type"];
type SmsSource = ParsedSmsTransaction["source"];
export type NativeSmsMessage = {
  body?: string;
  message?: string;
  sender?: string;
  senderId?: string;
};

export type SmsParseFailureReason =
  | "missing-amount"
  | "missing-keyword"
  | "missing-user"
  | "untrusted-sender";

export type SmsParseResult =
  | {
      transaction: ParsedSmsTransaction;
    }
  | {
      reason: SmsParseFailureReason;
      message?: string;
      status?: number;
      transaction: null;
    };

const SMS_DEBUG = typeof __DEV__ !== "undefined" && __DEV__;

const debugSmsParse = (step: string, data?: Record<string, unknown>) => {
  if (!SMS_DEBUG) {
    return;
  }

  console.log(`[SMS parser] ${step}`, data || "");
};

// Unambiguous banking words.
const strongExpensePattern = /\b(?:debited|withdrawn)\b/i;
const strongIncomePattern = /\b(?:credited|deposited)\b/i;
// Everyday words: these count only when the message also mentions a bank rail.
const weakExpensePattern = /\b(?:spent|paid|sent|purchase)\b/i;
const weakIncomePattern = /\b(?:received|refund(?:ed)?|cashback)\b/i;
const bankContextPattern =
  /\b(?:a\/?c|acct?|account|card|upi|bank|wallet|neft|imps|rtgs|vpa)\b/i;
// Messages that mention money but do not describe a completed transaction.
const ignoredPatterns = [
  /\b(?:otp|one[ -]time password|verification code)\b/i,
  /\b(?:will|shall|to) be (?:auto[- ]?)?(?:debited|deducted|paid|credited|withdrawn)\b/i,
  /\b(?:declined|failed|unsuccessful)\b/i,
  /\b(?:has requested|payment request|requested money|is due|due on|due date)\b/i,
  /\breceived\b.*\btowards\b.*\bcard\b/i,
];

const expenseCategoryKeywords: { category: string; pattern: RegExp }[] = [
  {
    category: "Food",
    pattern: /\b(?:restaurant|swiggy|zomato|food|cafe|dominos|pizza)/i,
  },
  {
    category: "Travel",
    pattern: /\b(?:ola\b|olacabs|uber|metro|fuel|petrol|rapido|irctc)/i,
  },
  {
    category: "Shopping",
    pattern: /\b(?:amazon|flipkart|myntra|shopping|meesho|ajio)/i,
  },
  {
    category: "Bills",
    pattern: /\b(?:bill|electricity|recharge|broadband|mobile|airtel|jio)/i,
  },
  { category: "Health", pattern: /\b(?:hospital|medical|pharmacy|apollo)/i },
];

const currencyAmountPatterns = [
  /(?:\binr|\brs\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi,
  /\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:inr\b|rs\b|₹)/gi,
];
// Some banks omit the currency: "debited by 500.00".
const phrasedAmountPattern =
  /\b(?:by|of|for|with|debited|credited|withdrawn|deposited)\s+([0-9][0-9,]*(?:\.[0-9]{1,2})?)(?![\w/-])/gi;

const cleanAmount = (value: string) => Number(value.replace(/,/g, ""));

const normalizeSmsInput = (input: string | NativeSmsMessage) => {
  if (typeof input === "string") {
    return {
      rawMessage: input,
      senderId: undefined,
    };
  }

  return {
    rawMessage: String(input.body || input.message || ""),
    senderId:
      typeof input.senderId === "string"
        ? input.senderId.trim()
        : typeof input.sender === "string"
          ? input.sender.trim()
          : undefined,
  };
};

export const isPhoneNumberSender = (senderId?: string) => {
  const compact = String(senderId || "")
    .trim()
    .replace(/[\s()-]/g, "");

  if (!/^\+?\d+$/.test(compact)) {
    return false;
  }

  const digitCount = compact.replace(/\D/g, "").length;

  return digitCount >= 10 && digitCount <= 15;
};

const firstIndex = (message: string, patterns: RegExp[]) => {
  const indexes = patterns
    .map((pattern) => message.search(pattern))
    .filter((index) => index >= 0);

  return indexes.length > 0 ? Math.min(...indexes) : -1;
};

const pickType = (
  expenseIndex: number,
  incomeIndex: number,
): SmsTransactionType | null => {
  if (expenseIndex < 0 && incomeIndex < 0) {
    return null;
  }

  if (expenseIndex < 0) {
    return "income";
  }

  return incomeIndex < 0 || expenseIndex <= incomeIndex ? "expense" : "income";
};

const getManualTransactionType = (
  message: string,
): SmsTransactionType | null => {
  if (ignoredPatterns.some((pattern) => pattern.test(message))) {
    return null;
  }

  const strong = pickType(
    firstIndex(message, [strongExpensePattern]),
    firstIndex(message, [strongIncomePattern]),
  );

  if (strong || !bankContextPattern.test(message)) {
    return strong;
  }

  return pickType(
    firstIndex(message, [weakExpensePattern]),
    firstIndex(message, [weakIncomePattern]),
  );
};

const getManualCategory = (message: string, type: SmsTransactionType) => {
  if (type === "income") {
    if (/\bsalary\b/i.test(message)) {
      return "Salary";
    }

    return /\b(?:refund|cashback)/i.test(message) ? "Refund" : "Cash";
  }

  return (
    expenseCategoryKeywords.find((item) => item.pattern.test(message))
      ?.category || "Other"
  );
};

const isBalanceAmount = (message: string, startIndex: number) => {
  // Look back only to the previous amount: "Bal INR 9,000. INR 75 debited".
  const context =
    message
      .slice(Math.max(0, startIndex - 30), startIndex)
      .split(/\d[.;]\s/)
      .pop() || "";

  return /\b(?:avl|available|bal|balance|closing|current)\b/i.test(context);
};

const findAmounts = (message: string, patterns: RegExp[]) =>
  patterns
    .flatMap((pattern) =>
      [...message.matchAll(pattern)].map((match) => ({
        amount: cleanAmount(match[1]),
        index: match.index ?? 0,
      })),
    )
    .filter(({ amount }) => Number.isFinite(amount) && amount > 0);

const getAmount = (message: string) => {
  const amounts = [
    ...findAmounts(message, currencyAmountPatterns),
    ...findAmounts(message, [phrasedAmountPattern]),
  ].filter(({ index }) => !isBalanceAmount(message, index));

  return amounts[0]?.amount ?? null;
};

const getDescription = (rawMessage: string, type: SmsTransactionType) => {
  const normalized = rawMessage.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return type === "income" ? "Detected income" : "Detected expense";
  }

  return normalized.length > 72
    ? `${normalized.slice(0, 69).trim()}...`
    : normalized;
};

export const getSmsDuplicateKey = (rawMessage: string) =>
  rawMessage.toLowerCase().replace(/\s+/g, " ").trim();

export const getNativeSmsMessageKey = (input: string | NativeSmsMessage) => {
  const { rawMessage, senderId } = normalizeSmsInput(input);
  return `${String(senderId || "").toLowerCase()}:${getSmsDuplicateKey(rawMessage)}`;
};

export const getSmsTransactionDuplicateKey = (transaction: ParsedSmsTransaction) =>
  `${String(transaction.senderId || "").toLowerCase()}:${transaction.type}:${getSmsDuplicateKey(transaction.rawMessage)}`;

export const isRecentSmsDuplicate = (
  fingerprint: string,
  pending: Array<{ duplicateKey?: string; createdAt?: unknown }>,
  now = Date.now(),
) => pending.some((item) => {
  const age = now - new Date(String(item.createdAt || "")).getTime();
  return item.duplicateKey === fingerprint && age >= 0 && age <= 7_000;
});

export const isSalaryCredit = (transaction: {
  type?: string;
  category?: string;
  rawMessage?: string;
  description?: string;
}) => transaction.type === "income" && (
  transaction.category?.toLowerCase() === "salary" ||
  /\bsalary\b/i.test(transaction.rawMessage || transaction.description || "")
);

export const getSmsDuplicateId = (rawMessage: string) => {
  const normalized = getSmsDuplicateKey(rawMessage);
  let hash = 0;

  for (let index = 0; index < normalized.length; index += 1) {
    hash = (hash * 31 + normalized.charCodeAt(index)) | 0;
  }

  return `sms_${Math.abs(hash).toString(36)}`;
};

const parseSmsManually = (
  rawMessage: string,
  source: SmsSource,
  senderId?: string,
): ParsedSmsTransaction | null => {
  const amount = getAmount(rawMessage);
  const type = getManualTransactionType(rawMessage);

  if (!amount || !type) {
    return null;
  }

  return {
    amount,
    category: getManualCategory(rawMessage, type),
    description: getDescription(rawMessage, type),
    duplicateKey: getSmsDuplicateKey(rawMessage),
    rawMessage,
    senderId,
    source,
    transactionDate: new Date().toISOString(),
    type,
  };
};

export const parseSmsMessageResult = async (
  input: string | NativeSmsMessage,
  source: SmsSource = "manual-paste",
): Promise<SmsParseResult> => {
  const { rawMessage, senderId } = normalizeSmsInput(input);
  const amount = getAmount(rawMessage);
  const hasKeyword = getManualTransactionType(rawMessage) !== null;

  debugSmsParse("local gate", {
    hasAmount: Boolean(amount),
    hasKeyword,
    messageLength: rawMessage.length,
    senderId,
    source,
  });

  if (
    source === "sms-auto" &&
    senderId &&
    isPhoneNumberSender(senderId)
  ) {
    debugSmsParse("phone-number sender rejected", { senderId });

    return { reason: "untrusted-sender", transaction: null };
  }

  if (!hasKeyword) {
    debugSmsParse("local gate rejected");

    return { reason: "missing-keyword", transaction: null };
  }

  const manualTransaction = parseSmsManually(rawMessage, source, senderId);

  if (manualTransaction) {
    debugSmsParse("manual parser accepted", {
      amount: manualTransaction.amount,
      category: manualTransaction.category,
      type: manualTransaction.type,
    });

    return { transaction: manualTransaction };
  }

  debugSmsParse("manual parser rejected");

  return { reason: "missing-amount", transaction: null };
};

export const parseSmsMessage = async (
  input: string | NativeSmsMessage,
  source: SmsSource = "manual-paste",
): Promise<ParsedSmsTransaction | null> => {
  const result = await parseSmsMessageResult(input, source);

  return result.transaction;
};
