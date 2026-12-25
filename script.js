// Live Pacific Time Clock
function updateClock() {
    const el = document.getElementById('clockValue');
    if (!el) return;
    const formatted = new Date().toLocaleString('en-US', {
        timeZone: 'America/Los_Angeles',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    });
    el.textContent = formatted + ' PT';
}
setInterval(updateClock, 1000);
updateClock();

// Live Discord Presence (Lanyard)
async function updateDiscordStatus() {
    const badge = document.getElementById('discordStatus');
    const label = document.getElementById('discordStatusLabel');
    if (!badge || !label) return;
    const uid = badge.getAttribute('data-discord-id');
    if (!uid) return;

    const colors = {
        online: ['ONLINE', '#3fb950'],
        idle: ['IDLE', '#eab308'],
        dnd: ['DO NOT DISTURB', '#f85149'],
        offline: ['OFFLINE', '#8d969e']
    };

    try {
        const res = await fetch('https://api.lanyard.rest/v1/users/' + encodeURIComponent(uid));
        const json = await res.json();
        if (!json.success || !json.data) return;
        const [text, color] = colors[json.data.discord_status] || colors.offline;
        badge.style.borderColor = color;
        const dot = badge.querySelector('i');
        if (dot) dot.style.color = color;
        const custom = (json.data.activities || []).find(a => a.type === 4 && a.state);
        label.textContent = custom ? custom.state : text;
    } catch (e) {}
}
updateDiscordStatus();
setInterval(updateDiscordStatus, 60000);

// Activity Heatmap (Repo Colors, Range Modes, Hover Tooltip & Click Viewer)
let tooltipEl = null;
function getTooltip() {
    if (!tooltipEl) {
        tooltipEl = document.createElement('div');
        tooltipEl.className = 'hm-tooltip';
        document.body.appendChild(tooltipEl);
    }
    return tooltipEl;
}

function openCommitsModal(isoDate, detail) {
    const modal = document.getElementById('commitsModal');
    const title = document.getElementById('commitsModalTitle');
    const body = document.getElementById('commitsModalBody');
    if (!modal || !title || !body) return;

    title.textContent = 'Activity on ' + isoDate + ' (' + (detail.total || 0) + ' commits)';
    const repos = detail.repos || [];
    body.innerHTML = repos.length
        ? repos.map(r => {
            const col = r.color || '#a855f7';
            const commitsHtml = (r.commits || []).map(c =>
                '<div class="commit-entry" style="border-left-color:' + col + ';">'
                + '<div class="commit-hash">' + (c.hash || '') + '</div>'
                + '<div>' + (c.message || '') + '</div>'
                + '</div>'
            ).join('');
            return '<div style="margin-bottom:14px;">'
                + '<span class="repo-badge" style="border-color:' + col + ';color:' + col + ';"><i class="fas fa-code-branch"></i> ' + r.name + ' (' + r.count + ')</span>'
                + commitsHtml
                + '</div>';
        }).join('')
        : '<p>No detailed commit messages available for this day.</p>';

    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
}

function renderHeatmap(dayMap, detailsMap, rangeDays) {
    const grid = document.getElementById('heatmapGrid');
    const summary = document.getElementById('heatmapSummary');
    if (!grid) return;

    const days = Number(rangeDays) || 90;
    const today = new Date();
    const tip = getTooltip();
    let total = 0;
    grid.innerHTML = '';

    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        const det = detailsMap[iso];
        const cnt = det ? det.total : (dayMap[iso] || 0);
        total += cnt;

        const lv = cnt === 0 ? '' : (cnt === 1 ? 'lv1' : (cnt <= 3 ? 'lv2' : (cnt <= 6 ? 'lv3' : 'lv4')));
        const cell = document.createElement('div');
        cell.className = 'hm-cell ' + lv + (cnt > 0 ? ' has-commits' : '');
        if (cnt > 0 && det && det.dominantColor) {
            cell.style.setProperty('--cell-color', det.dominantColor);
        }

        cell.addEventListener('mouseenter', (ev) => {
            let html = '<div class="hm-tip-date">' + iso + '</div>';
            if (det && det.repos && det.repos.length) {
                html += det.repos.map(r =>
                    '<div class="hm-tip-row"><span><span class="hm-tip-dot" style="background:' + (r.color || '#a855f7') + ';"></span>' + r.name + '</span><strong>' + r.count + '</strong></div>'
                ).join('');
                html += '<div class="hm-tip-hint">Click to open commit viewer</div>';
            } else {
                html += '<div>' + cnt + ' commit' + (cnt === 1 ? '' : 's') + '</div>';
            }
            tip.innerHTML = html;
            tip.style.display = 'block';
            tip.style.left = Math.min(window.innerWidth - 270, ev.clientX + 12) + 'px';
            tip.style.top = Math.max(10, ev.clientY - 12) + 'px';
        });

        cell.addEventListener('mousemove', (ev) => {
            tip.style.left = Math.min(window.innerWidth - 270, ev.clientX + 12) + 'px';
            tip.style.top = Math.max(10, ev.clientY - 12) + 'px';
        });

        cell.addEventListener('mouseleave', () => { tip.style.display = 'none'; });

        if (cnt > 0) {
            cell.addEventListener('click', () => {
                tip.style.display = 'none';
                openCommitsModal(iso, det || { total: cnt, repos: [] });
            });
        }
        grid.appendChild(cell);
    }

    if (summary) summary.textContent = total + ' updates in last ' + days + ' days';
}

async function initActivityHeatmap() {
    const box = document.getElementById('activityHeatmap');
    if (!box) return;
    const url = box.getAttribute('data-feed-url');
    const dayMap = {};
    const detailsMap = {};
    let activeRange = 90;

    box.querySelectorAll('.range-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            box.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeRange = Number(btn.getAttribute('data-range')) || 90;
            renderHeatmap(dayMap, detailsMap, activeRange);
        });
    });

    if (url) {
        try {
            const sep = url.includes('?') ? '&' : '?';
            const res = await fetch(url + sep + 't=' + Date.now());
            if (res.ok) {
                const json = await res.json();
                if (json.heatmap) {
                    Object.entries(json.heatmap).forEach(([k, v]) => { dayMap[k] = Number(v || 0); });
                }
                if (json.heatmapDetails) {
                    Object.assign(detailsMap, json.heatmapDetails);
                } else if (json.entries && json.entries.length) {
                    json.entries.forEach(e => {
                        const iso = (e.date || '').slice(0, 10);
                        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
                        dayMap[iso] = (dayMap[iso] || 0) + 1;
                        if (!detailsMap[iso]) detailsMap[iso] = { total: 0, dominantColor: e.color || '#a855f7', repos: [] };
                        detailsMap[iso].total++;
                        let repo = detailsMap[iso].repos.find(r => r.name === (e.project || 'Update'));
                        if (!repo) {
                            repo = { name: e.project || 'Update', color: e.color || '#a855f7', count: 0, commits: [] };
                            detailsMap[iso].repos.push(repo);
                        }
                        repo.count++;
                        repo.commits.push({ hash: e.tag || '', message: e.message || '' });
                        detailsMap[iso].repos.sort((a, b) => b.count - a.count);
                        detailsMap[iso].dominantColor = detailsMap[iso].repos[0].color;
                    });
                }
            }
        } catch (e) {}
    }

    renderHeatmap(dayMap, detailsMap, activeRange);
}
initActivityHeatmap();

// Series Episode Theater Data
const SERIES_DATA = {
  "manorOfMystery": {
    "title": "Manor Of Mystery",
    "playlists": [
      {
        "title": "Playlist Pending",
        "url": "#"
      }
    ],
    "episodes": [
      {
        "title": "Manor of Mystery: Prologue (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/yj0HZSeJCfM",
        "notes": "Hmmm i think i voiced this :3"
      },
      {
        "title": "Manor of Mystery: An Invitation (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/03F2ojpsLCU",
        "notes": "That total A- Hole"
      },
      {
        "title": "Manor of Mystery: Interrogations (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/YlQTuvhr7yM",
        "notes": "I swear i didnt kill him"
      }
    ]
  },
  "fredbearAndFriends": {
    "title": "Fredbear and Friends",
    "playlists": [
      {
        "title": "Season 1 Playlist",
        "url": "https://www.youtube.com/playlist?list=PLfNqwRsuXfrNk6Y56sm7y9apzcpJv3Mqe"
      },
      {
        "title": "Season 2 Playlist",
        "url": "https://www.youtube.com/playlist?list=PLfNqwRsuXfrMNYETPXVlFjYLjySIidbAl"
      }
    ],
    "episodes": [
      {
        "title": "Fredbears And Friends: A New Location?! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/GP8u2aQzmys",
        "notes": "Wasnt around for S1 or this video"
      },
      {
        "title": "Fredbears And Friends: Lost And Disgusted (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/AcCCh9qA-GI",
        "notes": "Wasnt here either."
      },
      {
        "title": "Fredbears And Friends: New Adjustments (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/QNN1vo6hl6U",
        "notes": "Started as a temp backup VA for fredbear. This was pretty funny to do i was having fun with /item replace entity to put blocks on my head lol."
      },
      {
        "title": "Fredbears And Friends: The Nightmares Within (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/3iBULXVSi2M",
        "notes": "Didnt voice in this but i did body act and setup the pose for Shadow Mike"
      },
      {
        "title": "Fredbears And Friends HS: RETURN OF THE FAZ-STEW! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/O_gqCR8NEHs",
        "notes": "Hey look at bonnies ears they are more detailed i wonder who did that? oh wait it was me lol. Also that def wasnt me in the oven at the start. Still gotta love fredbear being goofy and having a box on his head."
      },
      {
        "title": "Fredbears And Friends: Chica! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/8bKgsmzY3q4",
        "notes": "Wasnt here what so ever fredbear was offline"
      },
      {
        "title": "Fredbears And Friends: Grand Opening!  (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/CMwoer7PoUU",
        "notes": "there was a lot that happened during the recording of this but we love fredbear \"I wonder what would happen if i bit a kid\" -Fredbear"
      },
      {
        "title": "Fredbears And Friends: Rivals (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/PuheKuAIYoY",
        "notes": "Fredbear was offline for this so i wasnt present for this one either."
      },
      {
        "title": "Fredbears And Friends: Captain Foxy! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/PhaNfXGxOOg",
        "notes": "So many bloopers in this one, i was in the sails jumping around and sniping dark/mike with plastic balls i had to give everyone knockback resistance and resistance so they didnt die lol."
      },
      {
        "title": "Fredbears And Friends: Claustrophobia (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/yF8bjy8Y3rg",
        "notes": "No longer fredbear the original VA came back so last bit of me being fredbear unless they need a backup again."
      },
      {
        "title": "Fredbears And Friends: Re-Model (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/rSgoeJIWfsA",
        "notes": "Not Present"
      },
      {
        "title": "Fredbears And Friends: Night Fright! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/6dFyZgja8gg",
        "notes": "Not Present"
      },
      {
        "title": "Fredbears And Friends: A Couple Of Rats! (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/tU71u1pK14I",
        "notes": "Not Present"
      },
      {
        "title": "Fredbear And Friends: Sabotage (Minecraft FNAF Roleplay)",
        "url": "https://www.youtube.com/embed/JkHD-4Z71bA",
        "notes": "Body acted Foxy and the cook (you can hear me at the kitchen when Mike said foxy needed cough drops) lol"
      }
    ]
  },
  "endlessLabyrinth": {
    "title": "FNaF: Endless Labyrinth",
    "playlists": [
      {
        "title": "Watch Full Playlist",
        "url": "https://www.youtube.com/playlist?list=PLeYQuvlGh810"
      }
    ],
    "episodes": [
      {
        "title": "FNaF 6: Endless Labyrinth - Brand New Venture - S1 - EP1 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/QfXMTala8oc",
        "notes": "Not Present or apart of team"
      },
      {
        "title": "FNaF: Endless Labyrinth -  ALAKAZAM!! - S1 - EP2 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/bEKkLMby3AU",
        "notes": "Not Present or apart of team"
      },
      {
        "title": "FNaF: Endless Labyrinth -  Freakish Discovery - S1 - EP3 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/o6H2RkswfCo",
        "notes": "Not Present or apart of team"
      },
      {
        "title": "FNaF: Endless Labyrinth -  Helpy\u2019s Problem.. - S1 - EP4 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/4-k3rKxxQXs",
        "notes": "Not Present or apart of team"
      },
      {
        "title": "FNaF: Endless Labyrinth -  A Business Proposition - S1 - EP5 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/wFw1iryv1HQ",
        "notes": "Big plus- wait a minute 1 million dollars? GIVE ME THAT PLUSHY JAY also wasnt Present here"
      },
      {
        "title": "FNaF: Endless Labyrinth -  Sudden Changes - S1 - EP6 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/kjl8E0CmVFM",
        "notes": "Salis: \"I was very tempted to walk out and work at the daycare or wherever else...\" Anyway, I voiced in this and you can see all my work like the lighting system the datadiver and datapack the rolling doors and SOTM door."
      },
      {
        "title": "FNaF: Endless Labyrinth - Kitchen Troubles - S1 - EP7 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/YWRCLIQ721o",
        "notes": "This one was funny at the start but through out i was just a nerd ALSO MONTY WOULDNT GET OUT OF MY FACE"
      },
      {
        "title": "FNaF: Endless Labyrinth -  You fell right into our hands.. - S1 - EP8 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/ojHIk0l9GQ8",
        "notes": "Salis was legit high off meds after dealing with at home stuff and now a killer robot with a claw yeah i dont blame him"
      },
      {
        "title": "FNaF: Endless Labyrinth - Hidden Inventory - S1 - EP9 (Minecraft Roleplay)",
        "url": "https://www.youtube.com/embed/_RF4-U9spG4",
        "notes": "Wasnt present here but this is like the 3rd recording/redesign of this episode i recall. Any future episodes i will not be in due to my new absence from the team as a whole. My work as in the Custom mod they have might still remain it is entirely up to them what they want to do with it."
      }
    ]
  }
};

// Cancellation Notice Data
const CANCELLATION_NOTICE = {
    title: '// Reason for Cancellation',
    warning: 'This section addresses severe allegations of abuse, harassment, and Transphobia by former employer Flipside Productions.',
    paragraphs: [
        'I have officially ceased all involvement with Flipside Productions (MNaF, Timelord Tales, Poppy Playtime Together Again) and its former management (Semi).',
        'This decision was made following the emergence of serious allegations of misconduct against management, including sexual harassment, manipulation, and transphobia (FTM).',
        "My Part of the story is while working with Flipside Productions, I have seen multiple instances of these issues. Namely, When i first joined the team he expressed information about old drama from a smp he was apart of relating to SH and manipulation. Later, I noticed patterns of him having a weird thing with the waifu gamer sups cups and Very fan serviced feminine game characters. Eventually i noticed characters he plays are either children wanting to be overly mommy'd or overly sexualized or sensual. But the main thing that directly impacts me is the Professional Sabotage, Story short i had developers from The Fnaf mod one of the biggest fnaf minecraft mod teams attempt to reach out to me via SemiTransparent_/Flipside Productions, He didnt bother to contact me in any form about the matter but instead told them im not interested or looking for work or work with fabric which they were trying to hire me for their fabric port, in which this situation i wasnt aware of till a week later when he so casually mentioned after talking about bragging about the assets and functions in the mod i made for him FSUTILS.",
        'If anyone in the community has relevant information or needs to share their experiences or have questions, please contact me via email.'
    ],
    docWarning: 'The following external document contains detailed accounts from the victims regarding these offenses. Viewer discretion is strongly advised.',
    docUrl: 'https://docs.google.com/document/d/1pHVid7WChI7XTEj6AKVUJpiKnEsG4AgehmOpK_4a8Po/edit?usp=sharing'
};

function openSeriesModal(seriesKey) {
    const data = SERIES_DATA[seriesKey];
    const modal = document.getElementById('videoModal');
    if (!data || !modal) return;
    document.getElementById('modalTitle').textContent = data.title;
    renderEpisodePlayer(seriesKey, 0);
    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
}

function renderEpisodePlayer(seriesKey, activeIndex) {
    const list = document.getElementById('videoList');
    const data = SERIES_DATA[seriesKey];
    if (!data || !list) return;

    let html = '';
    if (data.playlists && data.playlists.length) {
        html += '<div class="playlist-bar">' + data.playlists.map(pl =>
            pl.url && pl.url !== '#'
                ? '<a href="' + pl.url + '" target="_blank" rel="noopener" class="btn-playlist"><i class="fab fa-youtube"></i> ' + pl.title + '</a>'
                : '<span class="btn-playlist disabled"><i class="fab fa-youtube"></i> ' + pl.title + '</span>'
        ).join('') + '</div>';
    }

    if (!data.episodes || !data.episodes.length) {
        html += '<p>Videos are not available for this project yet.</p>';
    } else {
        const ep = data.episodes[activeIndex] || data.episodes[0];
        html += '<div class="theater-layout">'
            + '<div>'
            + '<div class="video-wrapper"><iframe src="' + ep.url + '" allowfullscreen></iframe></div>'
            + '<h3 style="margin:12px 0 8px;">EP ' + (activeIndex + 1) + ' — ' + ep.title + '</h3>'
            + '<div class="warning-box"><strong>Dev Notes:</strong> ' + (ep.notes || '') + '</div>'
            + '</div>'
            + '<div class="theater-sidebar">'
            + '<div class="sidebar-header">Episodes (' + data.episodes.length + ')</div>'
            + '<div class="ep-picker-list">'
            + data.episodes.map((item, i) =>
                '<button type="button" class="ep-picker-btn ' + (i === activeIndex ? 'active' : '') + '" data-ep-series="' + seriesKey + '" data-ep-index="' + i + '">'
                + '<span>' + (i + 1) + '</span><span>' + item.title + '</span></button>'
            ).join('')
            + '</div></div></div>';
    }
    list.innerHTML = html;
}

function openCancelModal() {
    const modal = document.getElementById('cancelModal');
    const body = document.getElementById('cancelModalBody');
    if (!modal || !body) return;
    const d = CANCELLATION_NOTICE;
    body.innerHTML = '<h2 style="color:#ff5555;margin-top:0;">' + d.title + '</h2>'
        + '<div class="warning-box" style="border-left-color:#ff3333;background:rgba(50,0,0,0.3);color:#ffcccc;"><strong>[CONTENT WARNING]</strong> ' + d.warning + '</div>'
        + d.paragraphs.map(p => '<p>' + p + '</p>').join('')
        + '<div class="warning-box" style="border-left-color:#ffaa00;">' + d.docWarning + '</div>'
        + '<a href="' + d.docUrl + '" target="_blank" rel="noopener" class="social-pill" style="border-color:#ff3333;">Open External Document</a>';
    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
}

let moonModalController = null;
function openMoonModal() {
    const modal = document.getElementById('moonModal');
    const body = document.getElementById('moonModalBody');
    const status = document.getElementById('moonModalStatus');
    const refreshBtn = document.getElementById('moonModalRefresh');
    if (!modal || !body || !window.MoonViewer) return;

    if (!moonModalController) {
        moonModalController = window.MoonViewer.createController({
            bodyEl: body,
            statusEl: status,
            scrollEl: modal.querySelector('.modal-content'),
            isActive: () => modal.style.display === 'block'
        });
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => moonModalController.refresh(false));
        }
    }

    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
    moonModalController.refresh(true);
    moonModalController.startPolling();
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.style.display = 'none';
    if (id === 'videoModal') document.getElementById('videoList').innerHTML = '';
    if (id === 'moonModal' && moonModalController) moonModalController.stopPolling();
    document.body.style.overflow = '';
}

document.addEventListener('click', (e) => {
    if (e.target.closest('[data-moon-open]')) {
        openMoonModal();
        return;
    }
    const epBtn = e.target.closest('[data-ep-series]');
    if (epBtn) {
        renderEpisodePlayer(epBtn.getAttribute('data-ep-series'), Number(epBtn.getAttribute('data-ep-index')));
        return;
    }
    const seriesTrigger = e.target.closest('[data-series]');
    if (seriesTrigger) {
        openSeriesModal(seriesTrigger.getAttribute('data-series'));
        return;
    }
    if (e.target.closest('[data-cancel]')) {
        openCancelModal();
        return;
    }
    const closeTrigger = e.target.closest('[data-close-modal]');
    if (closeTrigger) {
        closeModal(closeTrigger.getAttribute('data-close-modal'));
        return;
    }
    if (e.target.classList && e.target.classList.contains('modal-overlay')) {
        closeModal(e.target.id);
    }
});

document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('[data-moon-open]')) {
        e.preventDefault();
        openMoonModal();
        return;
    }
    if (e.key === 'Escape') {
        const lightbox = document.querySelector('.moon-lightbox.open');
        if (lightbox) return;
        document.querySelectorAll('.modal-overlay').forEach(m => {
            if (m.style.display === 'block') closeModal(m.id);
        });
    }
});
