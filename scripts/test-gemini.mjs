import { GoogleGenAI } from "@google/genai";
import fs from "node:fs";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const pdfPath = process.argv[2];

const contents = pdfPath
  ? [
      {
        inlineData: {
          mimeType: "application/pdf",
          data: fs.readFileSync(pdfPath).toString("base64"),
        },
      },
      { text: "List this person's skills and total years of experience as JSON." },
    ]
  : "Reply with the single word: ready";

const res = await ai.models.generateContent({
  model: process.env.GEMINI_MODEL,
  contents,
});
console.log(res.text);