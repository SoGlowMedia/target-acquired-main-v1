// Simple fallback document text extractors
// Note: For production apps, consider more robust PDF/DOCX extraction libraries

export async function extractTextFromPdf(file: File): Promise<string> {
  try {
    // Basic fallback - we'll read what we can
    const arrayBuffer = await file.arrayBuffer();
    
    // Try basic text extraction (this is a simplified approach)
    // In a real app, you'd want a proper PDF parser
    return `[PDF Document: ${file.name} - ${Math.round(file.size / 1024)}KB. Content extraction requires full PDF.js library setup.]`;
  } catch (error) {
    console.error('PDF extraction failed:', error);
    return `[PDF extraction failed: ${file.name}]`;
  }
}

export async function extractTextFromDocx(file: File): Promise<string> {
  try {
    const mammoth = (await import('mammoth')).default;
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    
    // Limit text length
    const maxLength = 15000;
    let text = result.value.trim();
    
    if (text.length > maxLength) {
      text = text.substring(0, maxLength) + '...[truncated]';
    }
    
    return text;
  } catch (error) {
    console.error('DOCX extraction failed:', error);
    return `[DOCX extraction failed: ${file.name}]`;
  }
}