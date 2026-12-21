(() => {
  let adminToken = null;
  let sessionGeneration = 0;
  const status = () => document.getElementById('scoreUpdateStatus');
  const signOut = document.getElementById('calendarAdminSignOut');

  signOut.addEventListener('click', () => {
    adminToken = null;
    sessionGeneration++;
    signOut.hidden = true;
    status().textContent = 'Administrator session ended on this page.';
    document.dispatchEvent(new Event('calendar-admin-signout'));
  });

  async function request(url, options = {}, token = adminToken) {
    const response = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      const error = new Error(data.error || `Request failed (HTTP ${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function players(entry) {
    if (entry.kind === 'match' && entry.player1Name && entry.player2Name) return [entry.player1Name, entry.player2Name];
    if (entry.kind !== 'event') return null;
    const match = /^Week \d+: (.+?) \(home\) vs (.+?) \(away\)$/.exec(entry.title);
    if (!match || !match[1].trim() || !match[2].trim() || match[1].trim().toLowerCase() === match[2].trim().toLowerCase()) return null;
    return [match[1].trim(), match[2].trim()];
  }

  function button(text, handler) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.addEventListener('click', handler);
    return control;
  }

  function field(form, labelText, type, value = '') {
    const label = document.createElement('label');
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    label.appendChild(input);
    form.appendChild(label);
    return input;
  }

  function create(entry) {
    const names = players(entry);
    if (!names) return null;
    const container = document.createElement('div');
    const open = button('Edit scores (administrator)', () => {
      open.hidden = true;
      adminToken ? showScoreForm() : showLogin();
    });
    container.appendChild(open);

    function showLogin() {
      const form = document.createElement('form');
      form.className = 'calendar-score-form';
      const heading = document.createElement('h4');
      heading.textContent = 'Administrator sign in';
      form.appendChild(heading);
      const email = field(form, 'Email', 'email');
      email.required = true;
      email.autocomplete = 'username';
      const password = field(form, 'Password', 'password');
      password.required = true;
      password.autocomplete = 'current-password';
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      const submit = document.createElement('button');
      submit.type = 'submit';
      submit.textContent = 'Sign in to enter scores';
      form.appendChild(submit);
      form.appendChild(button('Cancel', () => { form.remove(); open.hidden = false; }));
      form.appendChild(message);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const current = sessionGeneration;
        submit.disabled = true;
        message.textContent = 'Signing in...';
        try {
          const login = await request('/api/auth/login', {
            method: 'POST', body: JSON.stringify({ email: email.value, password: password.value })
          }, null);
          if (!login.sessionId) throw new Error('The server did not return a session.');
          await request('/api/admin/racquetball/matches', {}, login.sessionId);
          if (!form.isConnected || current !== sessionGeneration) return;
          adminToken = login.sessionId;
          signOut.hidden = false;
          status().textContent = 'Administrator signed in on this page.';
          form.remove();
          showScoreForm();
        } catch (error) {
          if (form.isConnected && current === sessionGeneration) message.textContent = error.message;
        } finally {
          password.value = '';
          submit.disabled = false;
        }
      });
      container.appendChild(form);
      email.focus();
    }

    function showScoreForm() {
      const form = document.createElement('form');
      form.className = 'calendar-score-form';
      const heading = document.createElement('h4');
      heading.textContent = `${names[0]} (home) vs ${names[1]} (away)`;
      form.appendChild(heading);
      const inputs = [];
      for (let index = 0; index < 6; index++) {
        const input = field(form, `Game ${Math.floor(index / 2) + 1} · ${names[index % 2]}`, 'number',
          entry.result?.games[Math.floor(index / 2)]?.[index % 2] ?? '');
        input.min = '0'; input.max = '999'; input.step = '1';
        inputs.push(input);
      }
      const label = document.createElement('label');
      label.textContent = 'Forfeit';
      const forfeit = document.createElement('select');
      for (const [text, value] of [['Played games (no forfeit)', ''], [`Forfeit winner: ${names[0]}`, '1'], [`Forfeit winner: ${names[1]}`, '2']]) {
        const option = document.createElement('option');
        option.textContent = text; option.value = value; forfeit.appendChild(option);
      }
      if (entry.result?.forfeit) forfeit.value = String(entry.result.winner);
      label.appendChild(forfeit);
      form.appendChild(label);
      const submit = document.createElement('button');
      submit.type = 'submit';
      submit.textContent = 'Confirm / Correct Score';
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      form.appendChild(submit);
      form.appendChild(button('Cancel', () => { form.remove(); open.hidden = false; }));
      form.appendChild(message);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!window.confirm('Confirm this result immediately and update public standings?')) return;
        const current = sessionGeneration;
        const token = adminToken;
        const games = [[0, 1], [2, 3], [4, 5]]
          .filter(pair => pair.some(index => inputs[index].value !== ''))
          .map(pair => pair.map(index => inputs[index].value === '' ? null : Number(inputs[index].value)));
        submit.disabled = true;
        message.textContent = 'Saving score...';
        try {
          await request(`/api/admin/racquetball/matches/${encodeURIComponent(entry.id)}/result`, {
            method: 'POST', body: JSON.stringify(forfeit.value ? { forfeit: true, winner: Number(forfeit.value) } : { games })
          }, token);
          status().textContent = `Score confirmed for ${entry.title}. Standings updated.`;
          document.dispatchEvent(new Event('league-calendar-refresh'));
        } catch (error) {
          if ((error.status === 401 || error.status === 403) && current === sessionGeneration) {
            adminToken = null;
            sessionGeneration++;
            signOut.hidden = true;
            if (form.isConnected) { form.remove(); showLogin(); }
            status().textContent = 'Administrator session expired or is not authorized. Sign in again.';
          } else if (form.isConnected) message.textContent = error.message;
          else status().textContent = `Unable to save score: ${error.message}`;
        } finally { submit.disabled = false; }
      });
      container.appendChild(form);
      inputs[0].focus();
    }
    return container;
  }
  window.racquetballCalendarScore = { create };
})();
