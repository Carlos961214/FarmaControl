export interface OcrVertice {
  x?: number | null;
  y?: number | null;
}

export interface OcrPalabra {
  confidence?: number | null;
  symbols?: Array<{ text?: string | null } | null> | null;
}

export interface OcrParrafo {
  words?: Array<OcrPalabra | null> | null;
  boundingBox?: {
    vertices?: Array<OcrVertice | null> | null;
  } | null;
}

export interface OcrResultadoFoto {
  texto: string;
  anotacion: {
    pages?: Array<{
      blocks?: Array<{
        paragraphs?: Array<OcrParrafo | null> | null;
      } | null> | null;
    } | null> | null;
  } | null;
}
