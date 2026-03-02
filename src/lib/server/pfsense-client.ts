import 'server-only';

import axios from 'axios';
import https from 'node:https';
import { ZodError } from 'zod';
import { parseLeases, parseStaticMappings } from '@/src/lib/validation/dhcp';
import type { PfSenseLease, PfSenseStaticMapping } from '@/src/types/dhcp';

function getRequiredEnv(name: string): string {
  const value = process.env[name];

  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `http://${trimmed}`;
}

function getAxiosClient() {
  const baseURL = normalizeBaseUrl(getRequiredEnv('PFSENSE_BASE_URL'));
  const apiKey = getRequiredEnv('PFSENSE_API_KEY');
  const timeoutMs = Number(process.env.PFSENSE_API_TIMEOUT_MS ?? '10000');
  const allowInsecureTls = process.env.PFSENSE_ALLOW_INSECURE_TLS === 'true';
  const useHttps = baseURL.toLowerCase().startsWith('https://');

  return axios.create({
    baseURL,
    timeout: Number.isFinite(timeoutMs) ? timeoutMs : 10000,
    httpsAgent: allowInsecureTls && useHttps ? new https.Agent({ rejectUnauthorized: false }) : undefined,
    headers: {
      Accept: 'application/json',
      'x-api-key': apiKey,
    },
  });
}

function createResponsePreview(value: unknown): string | null {
  if (value == null) {
    return null;
  }

  if (typeof value === 'string') {
    return value.slice(0, 500);
  }

  try {
    return JSON.stringify(value).slice(0, 500);
  } catch {
    return null;
  }
}

function logPfSenseError(endpoint: string, error: unknown, userMessage: string) {
  if (!axios.isAxiosError(error)) {
    if (error instanceof ZodError) {
      console.error('pfSense response schema mismatch', {
        endpoint,
        userMessage,
        issues: error.issues,
      });
      return;
    }

    console.error('pfSense unknown error', {
      endpoint,
      userMessage,
      error: error instanceof Error ? error.message : String(error),
    });
    return;
  }

  console.error('pfSense request failed', {
    endpoint,
    userMessage,
    code: error.code,
    method: error.config?.method,
    baseURL: error.config?.baseURL,
    url: error.config?.url,
    status: error.response?.status,
    statusText: error.response?.statusText,
    responsePreview: createResponsePreview(error.response?.data),
  });
}

function explainAxiosError(error: unknown): string {
  if (error instanceof ZodError) {
    return 'pfSense API response format is not recognized. Verify API package version and endpoint compatibility.';
  }

  if (!axios.isAxiosError(error)) {
    return 'Unknown error while contacting pfSense API';
  }

  if (error.response?.status === 401 || error.response?.status === 403) {
    return 'pfSense authentication failed. Check API key and privilege assignments.';
  }

  if (error.response?.status === 404) {
    return 'pfSense API endpoint not found. Confirm REST API package installation and API version.';
  }

  if (error.response?.status === 503) {
    return 'pfSense API is temporarily unavailable. Try again in a moment.';
  }

  if (error.code === 'ERR_INVALID_URL') {
    return 'Invalid PFSENSE_BASE_URL. Use a host, http://host, or https://host format.';
  }

  if (error.code === 'ECONNABORTED') {
    return 'pfSense API request timed out. Check host/port, firewall rules, and PFSENSE_API_TIMEOUT_MS.';
  }

  if (error.code === 'ECONNREFUSED') {
    return 'Unable to connect to pfSense. Verify PFSENSE_BASE_URL and network reachability.';
  }

  if (error.code === 'ENOTFOUND') {
    return 'Unable to resolve pfSense host. Check PFSENSE_BASE_URL hostname or IP.';
  }

  if (error.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || error.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') {
    return 'TLS certificate validation failed. Install the pfSense cert or enable PFSENSE_ALLOW_INSECURE_TLS for local-only use.';
  }

  return error.message;
}

export async function fetchDhcpLeases(): Promise<PfSenseLease[]> {
  try {
    const client = getAxiosClient();
    const response = await client.get('/api/v2/status/dhcp_server/leases', {
      params: {
        limit: 0,
      },
    });

    return parseLeases(response.data);
  } catch (error) {
    const message = explainAxiosError(error);
    logPfSenseError('/api/v2/status/dhcp_server/leases', error, message);
    throw new Error(message);
  }
}

export async function fetchStaticMappings(): Promise<PfSenseStaticMapping[]> {
  try {
    const client = getAxiosClient();
    const response = await client.get('/api/v2/services/dhcp_server/static_mappings', {
      params: {
        limit: 0,
      },
    });

    return parseStaticMappings(response.data);
  } catch (error) {
    const message = explainAxiosError(error);
    logPfSenseError('/api/v2/services/dhcp_server/static_mappings', error, message);
    throw new Error(message);
  }
}
