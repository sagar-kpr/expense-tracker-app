import assert from "node:assert/strict";
import test from "node:test";
import { getTransactionTitle, learnCategories, suggestCategory } from "./transactionTitle.ts";

const paid = (name) => `ICICI Bank Acct XX123 debited for Rs 60.00 on 06-Dec-26; ${name} credited. UPI:123456789012. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766.`;

test("bank messages are shown as the shop or person", () => {
  for (const [text, expected] of [
    [paid("Gift Gallery"), "Gift Gallery"],
    [paid("ASHA KUMAR"), "Asha Kumar"],
    ["ICICI Bank Savings Account XX123 is debited for Rs 60.00 on 24-Dec-26 at 10:20:30 for payment to Corner Cafe from UPI App. UPI Ref. No.: 123456789012.", "Corner Cafe"],
    ["Dear Customer, Acct XX123 is credited with Rs 500.00 on 02-Nov-26 from RAVI KAPOOR. UPI:123456789012-ICICI Bank.", "Ravi Kapoor"],
    ["ICICI Bank SAVINGS Account XX123 will be debited for Rs 99.00 on 08-Dec-26 towards Autopay for APPLE MEDIA SER, Create Mandate", "Apple Media SER"],
    ["INR 450.00 spent on HDFC Bank Card xx1234 at SWIGGY on 02-Dec-26. Avl limit 5000", "Swiggy"],
    ["Rs.300 sent from Kotak Bank AC X123 to abc@upi on 02-12-26", "abc@upi"],
  ]) assert.equal(getTransactionTitle(text), expected);
});

test("personal notes, unknown formats and cut-off messages stay as written", () => {
  for (const text of ["Lunch at the office with Ravi", "All expenses cover till Friday, paid to mom", "ICICI Bank Acct XX123 debited for Rs 240.00 on 06-Dec-26; SOME VE...", "ICICI Bank Account XX123 is credited with Rs 5,000.00 on 01-Nov-26 by Account linked to mobile number XXXXX123."]) assert.equal(getTransactionTitle(text), text);
  assert.equal(getTransactionTitle("", "Food"), "Food");
});

test("categories are learned from past choices and never override a clear one", () => {
  const learned = learnCategories([
    { description: paid("SHARMA STORE"), category: "Food" }, { description: paid("Sharma Store"), category: "Food" },
    { description: paid("Sharma Store"), category: "Shopping" }, { description: paid("Sharma Store"), category: "Other" },
  ]);
  assert.equal(suggestCategory({ description: paid("Sharma Store"), category: "Other" }, learned), "Food");
  assert.equal(suggestCategory({ description: paid("Sharma Store"), category: "Bills" }, learned), "Bills");
  assert.equal(suggestCategory({ description: paid("New Shop"), category: "Other" }, learned), "Other");
});
