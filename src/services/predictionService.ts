import { mockPredictionDiagnostics } from '../data/mockPrediction';
import { mockPipelineStages } from '../data/mockPipeline';
import { PredictionModelDiagnostics, PipelineStageInfo, ActiveLocation } from '../types';
import { HistoricalForecastResponse } from '../types/chat';
import { aerotwinApi } from './aerotwinApi';
import { realtimeAqiService } from './realtimeAqiService';

/**
 * Prediction & Machine Learning Diagnostic Service
 * Connects the PredictionView dashboard to the AeroTwin FastAPI historical LSTM/CNN endpoint
 * while preserving the pipeline stages and demonstration diagnostic baseline.
 */
export const predictionService = {
  async getHistoricalForecast(
    lat: number,
    lon: number,
    signal?: AbortSignal,
    force = false
  ): Promise<HistoricalForecastResponse> {
    return aerotwinApi.getHistoricalForecast(lat, lon, signal, force);
  },

  async getModelDiagnostics(location?: ActiveLocation): Promise<PredictionModelDiagnostics> {
    if (location) {
      try {
        const bundle = await realtimeAqiService.fetchCompleteTelemetryForLocation(location);
        return bundle.predictionDiagnostics;
      } catch (err) {
        console.warn('Real-time prediction diagnostic error, falling back to demo baseline:', err);
      }
    }
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockPredictionDiagnostics), 60);
    });
  },

  async getPipelineStages(): Promise<PipelineStageInfo[]> {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockPipelineStages), 50);
    });
  },
};
