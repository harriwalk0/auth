'use strict';

const readline = require('node:readline');
const { ApiClient, CliError } = require('../api.js');
const { saveConfig, loadConfig } = require('../config.js');
const { success, error, output, colors } = require('../formatter.js');

function prompt(question, hideInput = false) {
  return new Promise(resolve => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    if (hideInput) {
      process.stdout.write(question);
      let input = '';
      const onData = (char) => {
        char = char.toString('utf8');
        if (char === '\n' || char === '\r' || char === '\u0004') {
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          rl.close();
          resolve(input.trim());
        } else if (char === '\u0008' || char === '\x7f') {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else {
          input += char;
          process.stdout.write('*');
        }
      };

      if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.on('data', onData);
      } else {
        rl.question('', ans => {
          rl.close();
          resolve(ans.trim());
        });
      }
    } else {
      rl.question(question, ans => {
        rl.close();
        resolve(ans.trim());
      });
    }
  });
}

async function loginCommand(args, flags) {
  const targetServer = flags.server || flags.s || loadConfig().server_url;

  // 1. Direct Token or API Key login
  if (flags.token || flags.t) {
    const token = flags.token || flags.t;
    const client = new ApiClient({ server: targetServer, token });
    const profile = await client.getProfile();
    saveConfig({ server_url: targetServer, token, user: profile.user || profile });
    success(`Logged in successfully as ${colors.bold}${profile.user?.username || profile.username || 'User'}${colors.reset} via Bearer Token.`, flags);
    return;
  }

  if (flags['api-key'] || flags.k) {
    const apiKey = flags['api-key'] || flags.k;
    const client = new ApiClient({ server: targetServer, apiKey });
    const profile = await client.getProfile();
    saveConfig({ server_url: targetServer, api_key: apiKey, user: profile.user || profile });
    success(`Authenticated successfully with API Key as ${colors.bold}${profile.user?.username || profile.username || 'API User'}${colors.reset}.`, flags);
    return;
  }

  // 2. Interactive or flag-based credentials login
  let username = flags.username || flags.u;
  let password = flags.password || flags.p;

  if (!username) {
    username = await prompt('UnoAuth Username / Email: ');
  }
  if (!password) {
    password = await prompt('Password: ', true);
  }

  if (!username || !password) {
    throw new CliError('Username and password are required for login.', 3);
  }

  const client = new ApiClient({ server: targetServer });
  let loginRes;
  try {
    loginRes = await client.login(username, password);
  } catch (err) {
    if (err.message && (err.message.includes('captcha') || err.message.toLowerCase().includes('captcha'))) {
      throw new CliError(
        `The server requires web captcha confirmation for interactive sign-in.\n` +
        `For reliable CLI authentication, use an API key or a token from the UnoAuth dashboard:\n` +
        `  ${colors.bold}unoauth login --api-key "uno_live_..."${colors.reset}\n` +
        `  ${colors.bold}unoauth login --token "<token>"${colors.reset}`,
        2
      );
    }
    throw err;
  }

  if (!loginRes.token) {
    throw new CliError('Login failed: Server did not return a session token.', 1, loginRes);
  }

  saveConfig({
    server_url: targetServer,
    token: loginRes.token,
    user: loginRes.user || { username }
  });

  success(`Logged in successfully as ${colors.bold}${username}${colors.reset} on ${colors.cyan}${targetServer}${colors.reset}.`, flags);
}

module.exports = {
  loginCommand
};
