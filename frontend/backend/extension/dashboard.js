const totalScansElement = document.getElementById("totalScans");
const averageScoreElement = document.getElementById("averageScore");
const highRiskScansElement = document.getElementById("highRiskScans");

const historyContainer = document.getElementById("historyContainer");
const emptyState = document.getElementById("emptyState");
const clearHistoryButton = document.getElementById("clearHistoryButton");


// Load scan history from browser storage

async function loadDashboard() {

    try {

        const result = await chrome.storage.local.get("scanHistory");

        const history = Array.isArray(result.scanHistory)
            ? result.scanHistory
            : []; 

        displayStatistics(history);
        displayHistory(history);

    } catch (error) {

        console.error("Unable to load dashboard:", error);

        historyContainer.textContent =
            "Unable to load scan history.";

    }
}


// Display dashboard statistics

function displayStatistics(history) {

    const total = history.length;

    const totalScore = history.reduce((sum, report) => {
        return sum + (Number(report.score) || 0);
    }, 0);

    const average = total > 0
        ? Math.round(totalScore / total)
        : 0;

    const highestScore = total > 0
        ? Math.max(...history.map(report =>
            Number(report.score) || 0
        ))
        : 0;

    totalScansElement.textContent = total;

    averageScoreElement.textContent = average + "%";

    highRiskScansElement.textContent = highestScore + "%";
}


// Display individual scan reports

function displayHistory(history) {

    historyContainer.replaceChildren();

    if (history.length === 0) {

        historyContainer.appendChild(emptyState);

        clearHistoryButton.disabled = true;

        return;
    }

    clearHistoryButton.disabled = false;

    history.forEach(report => {

        const card = document.createElement("div");
        card.className = "history-card";

        // Website information

        const top = document.createElement("div");
        top.className = "history-top";

        const details = document.createElement("div");

        const websiteName = document.createElement("h3");
        websiteName.textContent =
            report.product || report.site || "Scanned Website";

        const websiteUrl = document.createElement("div");
        websiteUrl.className = "history-url";
        websiteUrl.textContent = report.url || "URL unavailable";

        const date = document.createElement("div");
        date.className = "history-date";

        const scanDate = new Date(report.timestamp);

        date.textContent = isNaN(scanDate.getTime())
            ? "Date unavailable"
            : scanDate.toLocaleString();

        details.appendChild(websiteName);
        details.appendChild(websiteUrl);
        details.appendChild(date);

        const score = document.createElement("div");
        score.className = "history-score";
        score.textContent = (Number(report.score) || 0) + "%";

        top.appendChild(details);
        top.appendChild(score);

        card.appendChild(top);

        // Risk level

        const risk = document.createElement("span");
        risk.className = "risk-label";
        risk.textContent = report.riskLevel || "Unknown Risk";

        card.appendChild(risk);

        // Detected patterns

        const patternSection = document.createElement("div");
        patternSection.className = "pattern-list";

        const patternHeading = document.createElement("h4");
        patternHeading.textContent = "Detected Patterns";

        patternSection.appendChild(patternHeading);

        const patterns = Array.isArray(report.patterns)
            ? report.patterns
            : [];

        if (patterns.length === 0) {

            const noPatterns = document.createElement("p");
            noPatterns.className = "pattern-item";
            noPatterns.textContent = "No patterns recorded.";

            patternSection.appendChild(noPatterns);

        } else {

            patterns.forEach(pattern => {

                const item = document.createElement("p");
                item.className = "pattern-item";

                if (typeof pattern === "string") {

                    item.textContent = pattern;

                } else {

                    const name = pattern.name || pattern.pattern || "Detected Pattern";
                    const count = Number(pattern.count) || 0;

                    item.textContent = count > 0
                        ? `${name} — ${count} occurrence(s)`
                        : name;

                }

                patternSection.appendChild(item);

            });

        }

        card.appendChild(patternSection);

        historyContainer.appendChild(card);

    });

}


// Clear saved scan history

clearHistoryButton.addEventListener("click", async () => {

    const confirmed = confirm(
        "Are you sure you want to clear all scan history?"
    );

    if (!confirmed) {
        return;
    }

    try {

        await chrome.storage.local.set({
            scanHistory: []
        });

        loadDashboard();

    } catch (error) {

        console.error("Unable to clear history:", error);

        alert("Unable to clear scan history.");

    }

});


// Automatically refresh when scan history changes

chrome.storage.onChanged.addListener((changes, areaName) => {

    if (areaName === "local" && changes.scanHistory) {
        loadDashboard();
    }

});


// Load dashboard when opened

loadDashboard();