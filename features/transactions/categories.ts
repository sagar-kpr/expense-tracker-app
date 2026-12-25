export const EXPENSE_CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Health", "Subscriptions", "Loans", "Other"];
const BUSINESS_INCOME = ["Freelance", "Client", "Business", "Cash", "Commission", "Other"];
const SALARY_INCOME = ["Additional Funds", "Bonus", "Refund", "Cash", "Transfer", "Other"];

export const getExpenseCategories = () => EXPENSE_CATEGORIES;
export const getIncomeCategories = (isSalary: boolean) => (isSalary ? SALARY_INCOME : BUSINESS_INCOME);
