// import { GoogleGenerativeAI } from "@google/generative-ai";
// const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
// const model = genAI.getGenerativeModel({
//   model: "gemini-2.5-pro",
// });
import { GoogleGenAI } from '@google/genai';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
console.log("API KEY FOUND:", !! process.env.GEMINI_API_KEY);
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });


const prompt = `Attached is an image of a clinical report.
Go over the the clinical report and identify biomarkers that show slight or large abnormalities. Then summarize in 100 words. You may increase the word limit if the report has multiple pages. Do not output patient name, date etc. Make sure to include numerical values and key details from the report, including report title.
## Summary: `;

export async function POST(req: Request, res: Response) {
  const { base64 } = await req.json();
  const filePart = fileToGenerativePart(base64)

  console.log(filePart);
  // const generatedContent = await model.generateContent([prompt, filePart]);
  try {
  const generatedContent = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{
      parts: [
        { text: prompt },
        filePart,
      ],
    }],
  });

  console.log(generatedContent);

  return new Response(generatedContent.text || "", {
    status: 200,
  });

} catch (error: any) {
  console.error("FULL ERROR:");
  console.error(error);
  console.error(error.message);
  console.error(error.stack);

  return new Response(error.message || "Unknown error", {
    status: 500,
  });
}
}

function fileToGenerativePart(imageData: string) {
  return {
    inlineData: {
      data: imageData.split(",")[1],
      mimeType: imageData.substring(
        imageData.indexOf(":") + 1,
        imageData.lastIndexOf(";")
      ),
    },
  }
}
