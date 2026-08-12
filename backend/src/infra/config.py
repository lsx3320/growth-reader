# 全局常量配置（运行期可热更新，但本工具大部分为启动常量）
import os
import pathlib

DATA_DIR = pathlib.Path(os.environ.get("GROWTH_READER_DATA", "~/.growth-reader")).expanduser()
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "data.db"
UPLOAD_DIR = DATA_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# DeepSeek 默认连接（可在设置页覆盖）
DEFAULT_BASE_URL = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1")
DEFAULT_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-chat")
DEFAULT_MAX_TOKENS = 8192

# 切片常量
MIN_TOPICS_UNUSED = 0
FIXED_SPLIT_CHARS = 8000  # 固定字数兜底切片长度

# 分析预算（以 64K 上下文为锚点；deepseek-chat 上下文约 64K）
CONTEXT_WINDOW_ANCHOR = 64000
MAX_CHAPTER_LEN = 12000   # 超过则分段提取
RETRY_LEN = 8000
SEGMENT_ENABLED = True
LLM_CONCURRENCY = 3       # 云 API 并发上限
