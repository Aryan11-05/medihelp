# PDF Indexing Pipeline Guide

## Overview
The backend PDF indexing pipeline automatically reads all PDFs from the `medical-books` folder, extracts text, generates embeddings, and indexes them into your Pinecone vector database.

## Setup

### 1. Add PDF Files
Place your medical PDF files in the `medical-books` folder at the project root:
```
project-root/
  medical-books/
    medical-book-1.pdf
    medical-book-2.pdf
    ...
```

### 2. Environment Variables
Ensure you have the following environment variable set in your `.env.local` file:
```
PINECONE_API_KEY=your_pinecone_api_key_here
```

## Usage

### Trigger Indexing
Send a POST request to the `/api/uploadpdf` endpoint:

```bash
curl -X POST http://localhost:3000/api/uploadpdf
```

Or from your frontend:
```javascript
const response = await fetch('/api/uploadpdf', {
  method: 'POST'
});
const result = await response.json();
console.log(result);
```

### Response
```json
{
  "success": true,
  "message": "Successfully indexed 3 PDF(s) with 150 total chunks into namespace \"testspace\"."
}
```

## How It Works

1. **PDF Reading**: Reads all PDF files from the `medical-books` folder
2. **Text Extraction**: Uses `pdf-parse` to extract text content
3. **Text Chunking**: Splits text into chunks of ~1000 characters with 200-character overlap
4. **Embedding Generation**: Uses the `mixedbread-ai/mxbai-embed-large-v1` model to generate embeddings
5. **Pinecone Upsert**: Stores vectors in the `index-one` index under the `testspace` namespace

## Configuration

To modify the indexing behavior, edit `app/api/uploadpdf/route.ts`:

- `CHUNK_SIZE` (default: 1000) - Number of characters per chunk
- `CHUNK_OVERLAP` (default: 200) - Character overlap between chunks
- `INDEX_NAME` (default: "index-one") - Pinecone index name
- `NAMESPACE` (default: "testspace") - Pinecone namespace

## Metadata Stored
Each indexed chunk stores:
- `chunk`: The actual text content
- `source`: Name of the PDF file
- `chunkIndex`: Position of chunk within the document
- `totalChunks`: Total number of chunks from that PDF

## Querying
Your existing `queryPineconeVectorStore` function will automatically query from the default namespace. To query from the `testspace` namespace, use:

```javascript
import { queryPineconeVectorStore } from '@/utils';

// This will query from testspace if you update the config
const results = await queryPineconeVectorStore(client, "index-one", "testspace", "your query");
```

## Notes
- The API processes PDFs sequentially to avoid overwhelming the embedding model
- Upserts happen in batches of 10 to optimize Pinecone operations
- Failed PDF processing is logged but won't stop the entire batch
- Frontend remains completely unchanged
