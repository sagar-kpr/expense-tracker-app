import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

/** Opens the share sheet with a PDF. Browsers open their print window, which can save a PDF. */
export const sharePdf = async (html: string, title: string) => {
  if (Platform.OS === "web") {
    // Browsers print the current page, so print the document from its own frame.
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0";
    document.body.appendChild(frame);
    frame.contentDocument?.write(html);
    frame.contentDocument?.close();
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is not available on this device.");
  }

  await Sharing.shareAsync(uri, { dialogTitle: title, mimeType: "application/pdf", UTI: "com.adobe.pdf" });
};
