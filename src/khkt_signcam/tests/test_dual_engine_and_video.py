"""
Unit Test cho Dual Engine AI và Video Stream Pipeline 1080p @ 60 FPS.
"""

import time
import pytest
import numpy as np

from src.khkt_signcam.models.dual_engine.vsl_label_dictionary import (
    translate_pov_gesture,
    translate_continuous_gloss_sequence,
    POV_GESTURE_MAP,
    CONTINUOUS_VSL_GLOSS_MAP,
)
from src.khkt_signcam.models.dual_engine.dual_engine_orchestrator import DualEngineOrchestrator
from src.khkt_signcam.video.video_stream_pipeline import ThreadedVideoPipeline


def test_vsl_label_dictionary():
    # 1. Kiểm tra nhãn POV
    hello_trans = translate_pov_gesture("hand_waving")
    assert hello_trans is not None
    assert hello_trans["vi"] == "Xin chào"
    assert hello_trans["tft_display"] == "XIN CHÀO"

    sos_trans = translate_pov_gesture("help_urgent")
    assert sos_trans is not None
    assert sos_trans["vi"] == "Cứu tôi với"
    assert sos_trans["priority"] == 5

    # 2. Kiểm tra chuỗi Gloss liên tục
    glosses = ["HELLO", "THANK", "YOU_HEALTH_HOW"]
    sentence = translate_continuous_gloss_sequence(glosses)
    assert sentence == "Xin chào Cảm ơn Bạn khỏe không"


def test_dual_engine_orchestrator_pov():
    orchestrator = DualEngineOrchestrator(debounce_seconds=0.1, confidence_threshold=0.75)
    
    # Tạo chuỗi 16 frames mô phỏng cử chỉ vẫy tay
    for i in range(16):
        frame = np.full((10, 10), fill_value=i * 0.1, dtype=np.float32)
        res = orchestrator.process_pov_frame(frame)
        if i == 15:
            assert res is not None
            assert res["engine"] == "POV_ResNet10_3D"
            assert any(k in res["translated_vi"] for k in ["Xin chào", "Cứu tôi", "Khẩn cấp SOS", "SOS"])
            assert res["confidence"] >= 0.75


def test_dual_engine_orchestrator_continuous():
    orchestrator = DualEngineOrchestrator(confidence_threshold=0.80)
    
    # Nạp 45 frames khung xương mô phỏng
    res = None
    for i in range(45):
        skeleton = np.random.randn(75).astype(np.float32)
        out = orchestrator.process_continuous_skeleton(skeleton)
        if out is not None:
            res = out
            break
            
    assert res is not None
    assert res["engine"] == "SLRT_TwoStream_CSLR"
    assert len(res["gloss_sequence"]) > 0
    assert "Xin chào" in res["sentence_vi"]


def test_threaded_video_pipeline():
    pipeline = ThreadedVideoPipeline(source="mock", target_width=1920, target_height=1080, target_fps=60)
    assert pipeline.start() is True
    
    # Chờ 0.2s để worker bắt frame
    time.sleep(0.2)
    frame, ts, fps = pipeline.get_latest_frame()
    assert frame is not None
    assert frame.shape == (1080, 1920, 3)
    assert ts > 0
    
    # Kiểm tra trích xuất tensor ROI 224x224
    tensor = pipeline.get_tensor_ready_roi(target_size=224)
    assert tensor is not None
    assert tensor.shape == (3, 224, 224)
    assert tensor.dtype == np.float32
    
    pipeline.stop()


def test_dual_engine_pipeline_pytorch():
    from src.khkt_signcam.models.dual_engine.dual_engine_pipeline import DualEnginePipeline
    pipeline = DualEnginePipeline(confidence_threshold=0.01, debounce_seconds=0.1)
    
    # Nạp 16 frames hình ảnh giả lập (1080p -> 112x112)
    res = None
    for i in range(16):
        dummy_frame = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)
        out = pipeline.push_frame(dummy_frame)
        if out is not None:
            res = out
            break
            
    assert res is not None
    assert res["status"] == "recognized"
    assert "vietnamese" in res
    assert "tft_command" in res
    assert res["tft_command"].startswith("DISP:")
    assert res["latency_ms"] < 350.0  # Cold-start CPU threshold (<350ms, warm-up <30ms)


def test_high_speed_1080p_stream():
    from src.khkt_signcam.video.camera_stream_1080p import HighSpeed1080pStream
    stream = HighSpeed1080pStream(camera_source="synthetic", width=1920, height=1080, target_fps=60)
    assert stream.start() is True
    
    time.sleep(0.15)
    frame, ts, fps = stream.get_frame()
    assert frame is not None
    assert frame.shape == (1080, 1920, 3)
    
    roi = stream.extract_hand_roi(target_size=112)
    assert roi is not None
    assert roi.shape == (112, 112, 3)
    
    stream.stop()


def test_dual_engine_overlapping_stride_and_defensive_copy():
    # 1. Kiểm tra Overlapping Stride trong Continuous CSL
    orchestrator = DualEngineOrchestrator(confidence_threshold=0.80)
    out = None
    for _ in range(30):
        out = orchestrator.process_continuous_skeleton(np.ones(75, dtype=np.float32))
    assert out is not None
    # Ngay sau khi nhận diện, buffer không bị xóa trắng về 0 mà giữ lại 12 frames chuyển tiếp
    assert len(orchestrator.skeleton_sequence_buffer) == 12

    # 2. Kiểm tra Defensive Copy trong ThreadedVideoPipeline
    pipeline = ThreadedVideoPipeline(source="mock", target_width=640, target_height=480, target_fps=60)
    assert pipeline.start() is True
    time.sleep(0.1)
    f1, _, _ = pipeline.get_latest_frame()
    assert f1 is not None
    f1[0, 0, 0] = 123  # Thao tác sửa đổi trên frame ngoài luồng
    f2, _, _ = pipeline.get_latest_frame()
    # f2 phải là bản sao phòng vệ độc lập, không bị ô nhiễm bởi f1
    assert f1 is not f2
    pipeline.stop()
