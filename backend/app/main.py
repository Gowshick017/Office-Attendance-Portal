
from fastapi import FastAPI

app = FastAPI(
    title="AttendFlow AI",
    description="Smart Employee Attendance Management API",
    version="1.0.0"
)

@app.get("/")
def home():
    return {
        "message": "AttendFlow AI Backend is running",
        "status": "success"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "AttendFlow AI"
    }
