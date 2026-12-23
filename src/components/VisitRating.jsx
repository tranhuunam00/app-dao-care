import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';

const VISIT_RATING_TAGS = ['Bác sĩ tận tâm', 'Giải thích dễ hiểu', 'Chờ đợi ngắn', 'Nhân viên thân thiện', 'Cơ sở sạch sẽ'];

/** Khảo sát hài lòng sau lượt khám tại phòng khám (mời qua thông báo VISIT_SURVEY). 1 lượt khám = 1 đánh giá, gửi lại là sửa. */
export default function VisitRating({ patientId, visitId }) {
  const { toast } = useApp();
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(null);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    apiService
      .getVisitRating(patientId, visitId)
      .then((r) => {
        if (!alive) return;
        if (r?.rating) {
          setSaved(r.rating);
          setStars(r.rating);
          setTags(r.tags || []);
          setComment(r.comment || '');
        }
      })
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [patientId, visitId]);

  const submit = async () => {
    setSaving(true);
    try {
      await apiService.rateConsultation({ patientId, visitId, rating: stars, tags, comment: comment.trim() || undefined });
      setSaved(stars);
      toast('Cảm ơn bạn đã đánh giá buổi khám!');
    } catch (err) {
      toast(err.message || 'Chưa gửi được đánh giá. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return null;
  return (
    <section className="card">
      <h3 className="card__title" style={{ marginBottom: 6 }}>
        {saved ? `Bạn đã đánh giá ${saved} sao` : 'Bạn thấy buổi khám thế nào?'}
      </h3>
      <div className="star-picker" role="radiogroup" aria-label="Số sao hài lòng">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={n <= stars ? 'is-on' : ''} onClick={() => setStars(n)} aria-label={`${n} sao`}>
            <Star size={22} fill={n <= stars ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      {stars > 0 && (
        <>
          <div className="pill-chips">
            {VISIT_RATING_TAGS.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`pill-chip${active ? ' is-selected' : ''}`}
                  onClick={() => setTags((prev) => (active ? prev.filter((x) => x !== tag) : [...prev, tag]))}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <textarea
            className="textarea"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Góp ý thêm cho phòng khám (không bắt buộc)..."
            maxLength={500}
          />
          <button type="button" className="btn btn--primary" onClick={submit} disabled={saving}>
            {saving ? 'Đang gửi...' : saved ? 'Cập nhật đánh giá' : `Gửi ${stars} sao`}
          </button>
        </>
      )}
    </section>
  );
}
