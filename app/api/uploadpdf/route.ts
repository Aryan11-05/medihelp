import { NextRequest, NextResponse } from "next/server";
import { Pinecone } from "@pinecone-database/pinecone";
import { pipeline } from "@xenova/transformers";
import pdfParse from "pdf-parse";
import fs from "fs";
import path from "path";

const INDEX_NAME = "index-one";
const NAMESPACE = "testspace";
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const EMBEDDING_MODEL = "mixedbread-ai/mxbai-embed-large-v1";

let extractor: any = null;

async function getExtractor() {
  if (!extractor) {
    extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, {
      quantized: false,
    });
  }
  return extractor;
}

function splitTextIntoChunks(text: string): string[] {
  const chunks: string[] = [];
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];

  let currentChunk = "";

  for (const sentence of sentences) {
    if ((currentChunk + sentence).length > CHUNK_SIZE) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
      }
      currentChunk = sentence;
    } else {
      currentChunk += sentence;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

async function generateEmbedding(text: string): Promise<number[]> {
  const extractor = await getExtractor();
  const output = await extractor([text.replace(/\n/g, " ")], {
    pooling: "cls",
  });
  return output.tolist()[0];
}

async function indexPdfsFromFolder(): Promise<string> {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY environment variable is not set");
  }

  const client = new Pinecone({
    apiKey: process.env.PINECONE_API_KEY,
  });

  const folderPath = path.join(process.cwd(), "medical-books");

  // Check if folder exists
  if (!fs.existsSync(folderPath)) {
    return `Folder ${folderPath} does not exist. Please create it and add PDF files.`;
  }

  const files = fs.readdirSync(folderPath).filter((file) =>
    file.toLowerCase().endsWith(".pdf")
  );

  if (files.length === 0) {
    return "No PDF files found in medical-books folder.";
  }

  let totalChunksProcessed = 0;
  const index = client.Index(INDEX_NAME);

  for (const file of files) {
    try {
      const filePath = path.join(folderPath, file);
      const pdfBuffer = fs.readFileSync(filePath);

      // Extract text from PDF
      const pdfData = await pdfParse(pdfBuffer);
      const text = pdfData.text;

      if (!text || text.trim().length === 0) {
        console.log(`Skipping ${file}: No text extracted`);
        continue;
      }

      // Split into chunks
      const chunks = splitTextIntoChunks(text);

      // Generate embeddings and prepare vectors for upsert
      const vectors = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = await generateEmbedding(chunk);

        vectors.push({
          id: `${file}-chunk-${i}`,
          values: embedding,
          metadata: {
            chunk: chunk.substring(0, 5000), // Limit metadata size
            source: file,
            chunkIndex: i,
            totalChunks: chunks.length,
          },
        });
      }

      // Upsert to Pinecone in batches
      const batchSize = 10;
      for (let i = 0; i < vectors.length; i += batchSize) {
        const batch = vectors.slice(i, i + batchSize);
        await index.namespace(NAMESPACE).upsert(batch);
      }

      totalChunksProcessed += chunks.length;
      console.log(`Processed ${file}: ${chunks.length} chunks`);
    } catch (error) {
      console.error(`Error processing file ${file}:`, error);
    }
  }

  return `Successfully indexed ${files.length} PDF(s) with ${totalChunksProcessed} total chunks into namespace "${NAMESPACE}".`;
}

export async function POST(req: NextRequest) {
  try {
    const result = await indexPdfsFromFolder();
    return NextResponse.json({
      success: true,
      message: result,
    });
  } catch (error) {
    console.error("PDF indexing error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error occurred",
      },
      { status: 500 }
    );
  }
}