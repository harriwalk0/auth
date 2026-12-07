const readline = require('node:readline');
const { saveConfig, clearAuth } = require('../config.js');
const { printResult, printSuccess, printError } = require('../formatter.js');
const { ApiError } = require('../api-client.js');

function prompt(question, isPassword = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    if (isPassword && process.stdin.isTTY) {
      process.stdout.write(question);
      let query = '';
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.on('data', function onData(char) {
        char = char.toString();
        if (char === '\n' || char === '\r' || char === '\u0004') {
          process.stdin.setRawMode(false);
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          rl.close();
          resolve(query);
        } else if (char === '\u0003') {
          process.exit(130);
        } else if (char === '\u007f' || char === '\b') {
          if (query.length > 0) {
            query = query.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else {
          query += char;
          process.stdout.write('*');
        }
      });
    } else {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

async function loginCommand(client, config, args, flags) {
  const isJson = !!flags.json;

  // Direct API key login
  if (flags['api-key'] || flags.apiKey) {
    const key = (flags['api-key'] || flags.apiKey).trim();
    // Validate API key with a test call
    const keyClient = new client.constructor(config, { apiKey: key });
    try {
      await keyClient.get('/api/applications');
    } catch (err) {
      throw new ApiError(`Failed to authenticate with the API key: ${err.message}`, err.statusCode || 3);
    }

    saveConfig({
      apiUrl: client.apiUrl,
      apiKey: key,
      token: null,
      user: { role: 'developer', authType: 'api_key' }
    });

    printSuccess(`Authentication with the API key successful (${key.slice(0, 12)}...)`, isJson, {
      apiUrl: client.apiUrl,
      authType: 'api_key'
    });
    return;
  }

  // Direct Token login
  if (flags.token) {
    const token = flags.token.trim();
    const tokenClient = new client.constructor(config, { token });
    let profile = null;
    try {
      const res = await tokenClient.get('/api/auth/profile');
      profile = res.user || res;
    } catch (err) {
      throw new ApiError(`Failed to authenticate with the token: ${err.message}`, err.statusCode || 3);
    }

    saveConfig({
      apiUrl: client.apiUrl,
      token,
      apiKey: null,
      user: profile
    });

    printSuccess(`Authentication with the token successful (${profile.username || 'user'})`, isJson, {
      apiUrl: client.apiUrl,
      user: profile
    });
    return;
  }

  // Interactive or flag-based login
  let username = flags.username || flags.user || flags.u || args[0];
  let password = flags.password || flags.p;

  if (!username) {
    username = await prompt('Login / Email: ');
  }

  if (!password) {
    password = await prompt('Password: ', true);
  }

  if (!username || !password) {
    throw new ApiError('Login and password are required to sign in', 2);
  }

  try {
    const res = await client.post('/api/auth/login', {
      username,
      password
    });

    if (!res.token) {
      throw new ApiError(res.error || 'The server did not return an authorisation token', 1);
    }

    saveConfig({
      apiUrl: client.apiUrl,
      token: res.token,
      apiKey: null,
      user: res.user || { username }
    });

    printSuccess(`Signed in successfully! User: ${res.user ? res.user.username : username} (${res.user ? res.user.role : 'developer'})`, isJson, {
      apiUrl: client.apiUrl,
      token: res.token,
      user: res.user
    });
  } catch (err) {
    throw new ApiError(err.message, err.statusCode || 3);
  }
}

async function logoutCommand(client, config, args, flags) {
  const isJson = !!flags.json;

  if (config.token) {
    try {
      await client.post('/api/auth/logout');
    } catch (_) {}
  }

  clearAuth();
  printSuccess('You have signed out successfully. Local authorisation tokens removed.', isJson);
}

module.exports = {
  loginCommand,
  logoutCommand
};
