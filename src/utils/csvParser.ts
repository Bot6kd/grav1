export interface Question {
    id: number;
    concept: string;
    difficulty: string;
    question: string;
    correctAnswer: string;
    wrongAnswers: string[];
}

export const parseQuestions = (csvContent: string): Question[] => {
    const lines = csvContent.trim().split('\n');
    const questions: Question[] = [];

    // Skip header row
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;

        // Handle quoted strings (simple regex approach for this specific CSV format)
        // This regex matches either quoted fields or non-comma sequences
        const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);

        // Fallback to simple split if regex fails or for simple CSVs
        // Note: The provided CSV is simple enough that we might need to handle the commas inside quotes carefully
        // Let's use a more robust split logic or a library if needed, but for now custom logic:

        const parts: string[] = [];
        let currentPart = '';
        let inQuotes = false;

        for (let char of line) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                parts.push(currentPart.trim());
                currentPart = '';
            } else {
                currentPart += char;
            }
        }
        parts.push(currentPart.trim());

        if (parts.length >= 8) {
            questions.push({
                id: parseInt(parts[0]),
                concept: parts[1],
                difficulty: parts[2],
                question: parts[3].replace(/^"|"$/g, ''), // Remove surrounding quotes
                correctAnswer: parts[4],
                wrongAnswers: [parts[5], parts[6], parts[7]]
            });
        }
    }

    return questions;
};
