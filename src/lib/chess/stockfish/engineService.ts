import type { ComputerDifficulty } from '../../../types/chess';
import type { EngineRequest, EngineResponse } from './protocol';

export class ChessEngineService {
  private worker: Worker | null = null;
  private ready = false;
  private version = 'ChessBangla-AlphaBeta-1.0';
  private pending = new Map<
    string,
    {
      resolve: (value: EngineResponse) => void;
      reject: (err: Error) => void;
    }
  >();

  public isAvailable(): boolean {
    return typeof window !== 'undefined' && typeof Worker !== 'undefined';
  }

  public init(): Promise<string> {
    if (!this.isAvailable()) {
      return Promise.reject(new Error('Web Worker unsupported on this device'));
    }
    if (this.worker && this.ready) {
      return Promise.resolve(this.version);
    }

    return new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {
          type: 'module',
        });

        const timeout = setTimeout(() => {
          if (!this.ready) {
            reject(new Error('Engine initialization timed out'));
          }
        }, 6000);

        this.worker.onmessage = (e: MessageEvent<EngineResponse>) => {
          const data = e.data;
          if (data.type === 'READY') {
            this.ready = true;
            this.version = data.engineVersion;
            clearTimeout(timeout);
            resolve(this.version);
            return;
          }
          if ('requestId' in data && data.requestId) {
            const waiter = this.pending.get(data.requestId);
            if (waiter) {
              this.pending.delete(data.requestId);
              if (data.type === 'ERROR') {
                waiter.reject(new Error(data.message));
              } else {
                waiter.resolve(data);
              }
            }
          }
        };

        this.worker.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('Worker failed to start'));
        };
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Worker creation failed'));
      }
    });
  }

  public async getBestMove(
    fen: string,
    difficulty: ComputerDifficulty
  ): Promise<Extract<EngineResponse, { type: 'BEST_MOVE_RESULT' }>> {
    await this.init();
    const requestId = `bm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const req: EngineRequest = { type: 'BEST_MOVE', requestId, fen, difficulty };
    const res = await this.send(requestId, req);
    if (res.type !== 'BEST_MOVE_RESULT') {
      throw new Error('Unexpected engine response');
    }
    return res;
  }

  public async evaluatePosition(
    fen: string,
    depth = 2
  ): Promise<Extract<EngineResponse, { type: 'EVALUATION_RESULT' }>> {
    await this.init();
    const requestId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const req: EngineRequest = { type: 'EVALUATE_POSITION', requestId, fen, depth };
    const res = await this.send(requestId, req);
    if (res.type !== 'EVALUATION_RESULT') {
      throw new Error('Unexpected evaluation response');
    }
    return res;
  }

  private send(requestId: string, req: EngineRequest): Promise<EngineResponse> {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Engine not initialized'));
        return;
      }
      this.pending.set(requestId, { resolve, reject });
      this.worker.postMessage(req);
    });
  }

  public cancelAll(): void {
    for (const [id, waiter] of this.pending.entries()) {
      waiter.reject(new Error('Cancelled'));
      this.worker?.postMessage({ type: 'CANCEL', requestId: id } satisfies EngineRequest);
    }
    this.pending.clear();
  }

  public terminate(): void {
    this.cancelAll();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.ready = false;
    }
  }
}
