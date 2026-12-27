package tracker

import (
	"context"
	"crypto/rand"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Attachment is served with a content type selected by the server.
type Attachment struct {
	Name, Media string
	Data        []byte
}

// AddAttachment checks the board quota and saves the bytes in one transaction.
func (s *Service) AddAttachment(ctx context.Context, name, media string, data []byte) (string, error) {
	return storage.Transact(ctx, s.db, func(tx storage.Tx) string {
		validation.Require(tx.Number("SELECT coalesce(sum(length(data)),0) FROM attachment")+int64(len(data)) <= 512<<20, 413, "fileQuota")
		id := rand.Text()
		tx.Run("INSERT INTO attachment VALUES(?,?,?,?,?)", id, name, media, data, storage.Now())
		return id
	})
}

// Attachment loads the media type, name and bytes for a single download.
func (s *Service) Attachment(ctx context.Context, id string) (Attachment, error) {
	return storage.Transact(ctx, s.db, func(tx storage.Tx) Attachment {
		file := tx.One("SELECT name,media,data FROM attachment WHERE id=?", id)
		return Attachment{Name: file.Str("name"), Media: file.Str("media"), Data: file["data"].([]byte)}
	})
}
