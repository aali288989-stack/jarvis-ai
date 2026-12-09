'use strict';

const { openAiCompatible } = require('./openaiCompatible');

module.exports = openAiCompatible({
  id: 'openai',
  label: 'OpenAI',
  url: 'https://api.openai.com/v1/chat/completions',
  defaultModel: 'gpt-4o-mini'
});
