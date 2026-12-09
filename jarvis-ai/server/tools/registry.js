'use strict';

function createToolRegistry({ providerStatus } = {}) {
  const aiConfigured = !!(providerStatus && providerStatus.configuredCount);
  const aiConnected = !!(providerStatus && providerStatus.verified);
  const tools = [
    { id: 'ai.chat', name: 'AI conversation', type: 'core', status: aiConnected ? 'connected' : aiConfigured ? 'configured-unverified' : 'pending', detail: 'Answers come only from a real provider through the secure server. No fabricated replies.' },
    { id: 'command.execute', name: 'Command execution', type: 'core', status: 'implemented', detail: 'Allow-listed local actions only: task.add, task.complete, note.add, memory.add, research.add, ui.open, ui.search.' },
    { id: 'memory.local', name: 'Local memory', type: 'core', status: 'implemented', detail: 'User-approved memory facts stored in this browser; retrieval is keyword based.' },
    { id: 'memory.server', name: 'Server memory store', type: 'core', status: 'implemented', detail: 'Optional explicit-approval JSON store with add, list, delete and retrieval.' },
    { id: 'context.conversation', name: 'Conversation context', type: 'core', status: 'implemented', detail: 'Recent turns plus relevant approved memory are sent to the provider, within a size budget.' },
    { id: 'voice.stt', name: 'Speech to text', type: 'voice', status: 'browser-dependent', detail: 'Uses the browser SpeechRecognition API when available; not available in every browser.' },
    { id: 'voice.tts', name: 'Text to speech', type: 'voice', status: 'browser-dependent', detail: 'Uses the browser speechSynthesis API when available and enabled.' },
    { id: 'research.web', name: 'Live web research', type: 'research', status: 'pending', detail: 'No search provider or crawler is configured. No live sources are fetched.' },
    { id: 'files.manage', name: 'Local file list', type: 'files', status: 'implemented-client', detail: 'Browser-only file metadata and previews; nothing is uploaded.' },
    { id: 'automation', name: 'Automation', type: 'automation', status: 'pending', detail: 'No automation runtime is connected.' },
    { id: 'integrations', name: 'App integrations', type: 'integrations', status: 'pending', detail: 'No third-party app integration exists.' }
  ];
  return {
    list: () => tools.map(t => ({ ...t })),
    get: id => tools.find(t => t.id === id) || null
  };
}

module.exports = { createToolRegistry };
