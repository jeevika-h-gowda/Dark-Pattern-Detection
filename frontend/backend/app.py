import os
from datetime import datetime, timezone
from urllib.parse import urlparse

from flask import Flask, request, jsonify
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from dotenv import load_dotenv


# Load MongoDB credentials from the .env file next to this app.py
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))

app = Flask(__name__)

# Allow requests from the Chrome extension during development
CORS(app)

# Our five supported detection categories
PATTERN_CATEGORIES = [
    "Urgency / Scarcity",
    "Preselected Options",
    "Confirmshaming",
    "Hidden Costs",
    "Disguised Ads"
]

# Websites supported by our project
ALLOWED_DOMAINS = [
    "amazon.in",
    "amazon.com",
    "flipkart.com",
    "bookmyshow.com",
    "makemytrip.com",
    "dominos.co.in"
]

# ------------------------------------------------------------------
# MongoDB connection
# Uses MONGO_URI from .env (Atlas). If it is missing, falls back to a
# MongoDB installed on this computer so saving still works.
# ------------------------------------------------------------------
MONGO_URI = os.getenv("MONGO_URI") or "mongodb://localhost:27017"

mongo_client = None
reports_collection = None

try:
    mongo_client = MongoClient(
        MONGO_URI,
        serverSelectionTimeoutMS=5000
    )

    # Test the connection immediately and print the result
    mongo_client.admin.command("ping")

    database = mongo_client["dark_scan_db"]
    reports_collection = database["scan_reports"]

    print("MongoDB connected successfully.")

except Exception as error:
    print("MongoDB CONNECTION FAILED:", error)
    print("Check MONGO_URI in .env and Atlas Network Access (IP address).")

    # Keep the collection available so a later save can still retry
    try:
        database = mongo_client["dark_scan_db"]
        reports_collection = database["scan_reports"]
    except Exception:
        reports_collection = None


def is_supported_website(url):
    """Check whether the URL belongs to one of our five websites."""

    try:
        parsed_url = urlparse(url)

        if parsed_url.scheme not in ["http", "https"]:
            return False

        hostname = (parsed_url.hostname or "").lower()

        if not hostname:
            return False

        if parsed_url.username or parsed_url.password:
            return False

        for domain in ALLOWED_DOMAINS:
            if hostname == domain or hostname.endswith("." + domain):
                return True

        return False

    except Exception:
        return False


@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "Dark Scan Flask backend is running."
    })


@app.route("/api/health", methods=["GET"])
def health():
    """Check backend and database connection."""

    database_status = "not configured"

    if mongo_client is not None:
        try:
            mongo_client.admin.command("ping")
            database_status = "connected"
        except PyMongoError as error:
            database_status = "disconnected: " + str(error)[:200]

    return jsonify({
        "backend": "running",
        "database": database_status
    })


@app.route("/api/reports", methods=["POST"])
def save_report():
    """Receive a scan report from the Chrome extension."""

    if reports_collection is None:
        return jsonify({
            "success": False,
            "message": "MongoDB is not configured."
        }), 503

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Invalid JSON request."
        }), 400

    url = data.get("url")
    score = data.get("score")
    patterns = data.get("patterns")

    if not isinstance(url, str) or not is_supported_website(url):
        return jsonify({
            "success": False,
            "message": "This website is not supported."
        }), 400

    if isinstance(score, bool) or not isinstance(score, (int, float)):
        return jsonify({
            "success": False,
            "message": "Invalid risk score."
        }), 400

    if not 0 <= score <= 100:
        return jsonify({
            "success": False,
            "message": "Risk score must be between 0 and 100."
        }), 400

    if not isinstance(patterns, list):
        return jsonify({
            "success": False,
            "message": "Invalid detection results."
        }), 400

    if not all(isinstance(item, dict) for item in patterns):
        return jsonify({
            "success": False,
            "message": "Each detection result must be an object."
        }), 400

    parsed_url = urlparse(url)
    hostname = parsed_url.hostname.lower()

    report = {
        "site": hostname,
        "url": url,
        "score": score,
        "patterns": patterns,
        "categories": PATTERN_CATEGORIES,
        "created_at": datetime.now(timezone.utc)
    }

    try:
        result = reports_collection.insert_one(report)

        print("Report saved:", result.inserted_id)

        return jsonify({
            "success": True,
            "message": "Scan report saved successfully.",
            "report_id": str(result.inserted_id)
        }), 201

    except PyMongoError as error:
        print("Database save error:", error)

        return jsonify({
            "success": False,
            "message": "Could not save the scan report. Check MongoDB connection."
        }), 500


@app.route("/api/reports", methods=["GET"])
def get_reports():
    """Retrieve previously saved scan reports."""

    if reports_collection is None:
        return jsonify({
            "success": False,
            "message": "MongoDB is not configured."
        }), 503

    try:
        limit = request.args.get("limit", default=20, type=int)

        if limit is None or limit < 1:
            limit = 20

        limit = min(limit, 100)

        reports = list(
            reports_collection
            .find()
            .sort("created_at", -1)
            .limit(limit)
        )

        for report in reports:
            report["_id"] = str(report["_id"])
            report["created_at"] = report["created_at"].isoformat()

        return jsonify({
            "success": True,
            "count": len(reports),
            "reports": reports
        })

    except PyMongoError as error:
        print("Database retrieval error:", error)

        return jsonify({
            "success": False,
            "message": "Could not retrieve scan reports."
        }), 500


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
