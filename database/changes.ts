import * as SQLite from "expo-sqlite";

/**
 * Runs once after a burst of row changes. SQLite reports every row, so saving
 * 100 transactions would otherwise reload the whole table 100 times.
 */
export const onTableChange = (tables: string[], run: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const subscription = SQLite.addDatabaseChangeListener((event) => {
    if (!tables.includes(event.tableName) || timer) return;

    timer = setTimeout(() => {
      timer = undefined;
      run();
    }, 40);
  });

  return {
    remove: () => {
      clearTimeout(timer);
      subscription.remove();
    },
  };
};
