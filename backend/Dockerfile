# 后端：FastAPI + SQLite（Docker 化，绕开本机 Python 环境问题）
FROM python:3.11-slim

WORKDIR /app

# 依赖（容器内 pip 下载，走 Docker 网络）
RUN pip install --no-cache-dir \
    fastapi \
    "uvicorn[standard]" \
    aiosqlite \
    httpx \
    pydantic \
    pydantic-settings \
    python-dotenv \
    jieba \
    python-multipart

COPY src ./src

# 数据目录（挂载卷）
ENV GROWTH_READER_DATA=/data
RUN mkdir -p /data

EXPOSE 8010
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8010"]
