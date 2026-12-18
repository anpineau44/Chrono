const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

let timers = {};
const logs = [];
const ADMIN_PASSWORD = 'lelexta'; // change ce mot de passe !
const ADD_TIME = 2700; // en secondes
const prenoms = {
    timer1: "Florian",
    timer2: "Jules",
    timer3: "Amaury",
    timer4: "Lenaelle",
    timer5: "Antoine",
    timer6: "Quentin",
    timer7: "Emma",
    timer8: "Jay",
    timer9: "Meline"
};

const getEmoji = (rank) => {
    switch (rank) {
        case 0: return "☠️"; // Top 1
        case 1: return "💀";
        case 2: return "💥";
        case 3: return "🧠";
        case 4: return "💉";
        default: return "💊";
    }
};

const generateRanking = () => {
    const totals = {};
    logs.forEach(log => {
        if (!totals[log.name]) {
            totals[log.name] = 0;
        }
        totals[log.name] = Math.max(totals[log.name], log.addCount);
    });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
};

const startOrAddTime = (timerId) => {

    if (!timers[timerId]) {
        timers[timerId] = {
            timeRemaining: 0,
            addCount: 0,
            intervalId: null
        };
    }

    timers[timerId].timeRemaining += ADD_TIME;
    timers[timerId].addCount += 1;
    timers[timerId].lastAdd = {
        amount: ADD_TIME,
        timestamp: Date.now()
    };

    // On émet la mise à jour immédiatement après l'ajout
    io.emit('timeUpdate', {
        timerId,
        timeRemaining: timers[timerId].timeRemaining,
        addCount: timers[timerId].addCount
    });

    if (!timers[timerId].intervalId) {
        timers[timerId].intervalId = setInterval(() => {
            if (timers[timerId].timeRemaining <= 0) {
                clearInterval(timers[timerId].intervalId);
                timers[timerId].intervalId = null;
                timers[timerId].timeRemaining = 0;
                io.emit('timeUpdate', {
                    timerId,
                    timeRemaining: 0,
                    addCount: timers[timerId].addCount
                });
                return;
            }

            timers[timerId].timeRemaining -= 1;
            io.emit('timeUpdate', {
                timerId,
                timeRemaining: timers[timerId].timeRemaining,
                addCount: timers[timerId].addCount
            });
        }, 1000);
    }

    // Log l'ajout
    logs.push({
        timerId,
        name: prenoms[timerId] || timerId, // récupère le prénom si dispo
        timestamp: new Date().toISOString(),
        addCount: timers[timerId].addCount
    });
};

app.get('/start/:timerId', (req, res) => {
    const { timerId } = req.params;
    startOrAddTime(timerId);
    res.json({ message: `+${ADD_TIME}s pour ${timerId}` });
});

app.get('/undo/:timerId', (req, res) => {
    const { timerId } = req.params;
    const timer = timers[timerId];

    if (!timer || !timer.lastAdd) {
        return res.status(400).json({ message: 'Aucun ajout à annuler.' });
    }

    const now = Date.now();
    const diff = (now - timer.lastAdd.timestamp) / 1000;

    if (diff <= 5) {
        timer.timeRemaining -= timer.lastAdd.amount;
        timer.addCount -= 1;
        if (timer.timeRemaining < 0) timer.timeRemaining = 0;
        delete timer.lastAdd;

        io.emit('timeUpdate', {
            timerId,
            timeRemaining: timer.timeRemaining,
            addCount: timer.addCount
        });

        return res.json({ message: `Ajout annulé pour ${timerId}` });
    } else {
        return res.status(400).json({ message: 'Trop tard pour annuler.' });
    }
});

app.get('/reset', (req, res) => {
    const { password } = req.query;
    if (password !== ADMIN_PASSWORD) {
        return res.status(403).json({ message: 'Mot de passe incorrect.' });
    }

    Object.keys(timers).forEach(timerId => {
        clearInterval(timers[timerId].intervalId);
    });

    timers = {};

    io.emit('timeUpdate', {
        timerId: 'all',
        reset: true
    });

    return res.json({ message: 'Tous les chronos ont été réinitialisés.' });
});

app.get('/logs', (req, res) => {
    const { password } = req.query;
    if (password !== 'lele') {
        return res.status(403).send('Accès refusé');
    }

    const ranking = generateRanking();

    let html = `
        <h2>📋 Historique des Ajouts</h2>
        <table border="1" cellpadding="6" cellspacing="0">
            <tr><th>Nom</th><th>Heure</th><th>Ajouts</th></tr>
            ${logs.map(log => `
                <tr>
                    <td>${log.name}</td>
                    <td>${new Date(log.timestamp).toLocaleString()}</td>
                    <td>${log.addCount}</td>
                </tr>
            `).join('')}
        </table>

        <h2>💊 Classement des gros drogués, ça mère 💊</h2>
        <table border="1" cellpadding="6" cellspacing="0">
            <tr><th>Rang</th><th>Nom</th><th>Ajouts Max</th><th>État</th></tr>
            ${ranking.map(([name, count], i) => `
                <tr>
                    <td>#${i + 1}</td>
                    <td>${name}</td>
                    <td>${count}</td>
                    <td style="font-size: 24px;">${getEmoji(i)}</td>
                </tr>
            `).join('')}
        </table>
    `;
    res.send(html);
});

app.use(express.static('public'));

server.listen(3000, () => {
    console.log('Serveur démarré sur http://localhost:3000');
});
