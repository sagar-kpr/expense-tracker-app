import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Html({ children }: PropsWithChildren) {
  return (
    <html
      lang="en"
      style={{ backgroundColor: "#F7F7F7", colorScheme: "only light" }}
    >
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <title>Expense Tracker</title>
        <meta name="color-scheme" content="only light" />
        <meta
          name="description"
          content="A simple expense tracker for salary and self-employed people."
        />
        <meta name="theme-color" content="#16A34A" />
        <link rel="manifest" href="/manifest.json" />
        {/* iOS darkens icons with a white background, so this one is solid green. */}
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" href="/favicon.png" />
        <ScrollViewStyleReset />
        <style>{`
          html,
          body,
          #root {
            background-color: #F7F7F7;
            color-scheme: only light !important;
          }
        `}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
