import { useCallback, useRef, useState } from 'react';
import { generateConceptImage } from '../lib/text-to-image-api';
import type { ConceptImage } from '../lib/text-to-image-api';

export type TextToImageStatus = 'idle' | 'generating' | 'ready' | 'failed';

interface TextToImageState {
  status: TextToImageStatus;
  conceptImage: ConceptImage | null;
  error: string | null;
}

const INITIAL_STATE: TextToImageState = {
  status: 'idle',
  conceptImage: null,
  error: null,
};

export function useTextToImageAgent() {
  const [state, setState] = useState(INITIAL_STATE);
  const requestRef = useRef<AbortController | null>(null);

  const generate = useCallback(async (prompt: string) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setState({ status: 'generating', conceptImage: null, error: null });

    try {
      const conceptImage = await generateConceptImage(prompt.trim(), controller.signal);
      if (controller.signal.aborted) return;
      setState({ status: 'ready', conceptImage, error: null });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({
        status: 'failed',
        conceptImage: null,
        error: error instanceof Error ? error.message : '概念图生成失败，请稍后重试',
      });
    }
  }, []);

  const reset = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setState(INITIAL_STATE);
  }, []);

  return { ...state, generate, reset };
}
