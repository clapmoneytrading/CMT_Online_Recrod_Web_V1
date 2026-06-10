import { GoogleGenAI, Type } from "@google/genai";

/**
 * Service to handle Google Gemini AI operations.
 */
export class GeminiService {
    private ai: GoogleGenAI | null = null;

    private getClient(): GoogleGenAI {
        if (this.ai) return this.ai;

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            throw new Error("GEMINI_API_KEY is not set. Add it to .env.local to use AI subtitles or backgrounds.");
        }

        this.ai = new GoogleGenAI({ apiKey });
        return this.ai;
    }

    /**
     * Transcribes audio from a video blob or audio blob and returns synced subtitles.
     */
    async transcribeAudio(blob: Blob): Promise<any[]> {
        try {
            // Convert blob to base64
            const reader = new FileReader();
            const base64Promise = new Promise<string>((resolve) => {
                reader.onloadend = () => {
                    const base64String = (reader.result as string).split(',')[1];
                    resolve(base64String);
                };
            });
            reader.readAsDataURL(blob);
            const base64Data = await base64Promise;

            const response = await this.getClient().models.generateContent({
                model: 'gemini-3-flash-preview',
                contents: {
                    parts: [
                        { text: "Transcribe the audio from this video and provide precisely synced subtitles. Return a JSON array of objects, each with 'start' (seconds), 'end' (seconds), and 'text' (the transcript for that segment). Keep segments short (max 5-7 words per segment)." },
                        { inlineData: { mimeType: blob.type || 'video/webm', data: base64Data } }
                    ]
                },
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                start: { type: Type.NUMBER },
                                end: { type: Type.NUMBER },
                                text: { type: Type.STRING },
                            },
                        },
                    },
                }
            });

            const text = response.text;
            if (!text) throw new Error("No transcription generated.");
            
            return JSON.parse(text);
        } catch (error) {
            console.error("Gemini Transcription Error:", error);
            throw error;
        }
    }

    /**
     * Generates an image based on a text prompt.
     * @param prompt The description of the image to generate.
     * @returns A base64 data URL of the generated image.
     */
    async generateBackground(prompt: string): Promise<string> {
        try {
            const response = await this.getClient().models.generateContent({
                model: 'gemini-3.1-flash-image-preview',
                contents: {
                    parts: [{ text: `Create a professional virtual background for a video call: ${prompt}` }],
                },
                config: {
                    imageConfig: {
                        aspectRatio: "16:9",
                        imageSize: "1K"
                    },
                },
            });

            const candidate = response.candidates?.[0];
            if (!candidate?.content?.parts) {
                throw new Error("No content generated from the model.");
            }

            for (const part of candidate.content.parts) {
                if (part.inlineData) {
                    return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
                }
            }

            throw new Error("No image data found in the response parts.");
        } catch (error) {
            console.error("Gemini Image Generation Error:", error);
            throw error;
        }
    }
}

export const geminiService = new GeminiService();
