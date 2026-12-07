from django.db import migrations


def copy_embeddings_forward(apps, schema_editor):
    Chunk = apps.get_model("knowledge", "Chunk")
    database = schema_editor.connection.alias

    chunks = Chunk.objects.using(database).all().iterator()

    copied = 0

    for chunk in chunks:
        embedding = chunk.embedding

        if not isinstance(embedding, list) or len(embedding) != 768:
            raise ValueError(
                f"Chunk {chunk.pk} has an invalid embedding. "
                "Expected a list containing 768 values."
            )

        chunk.embedding_vector = embedding
        chunk.save(
            using=database,
            update_fields=["embedding_vector"],
        )

        copied += 1

    print(f"Successfully copied {copied} embeddings.")


def reverse_copy(apps, schema_editor):
    Chunk = apps.get_model("knowledge", "Chunk")
    database = schema_editor.connection.alias

    for chunk in Chunk.objects.using(database).all().iterator():
        chunk.embedding_vector = None
        chunk.save(
            using=database,
            update_fields=["embedding_vector"],
        )


class Migration(migrations.Migration):

    dependencies = [
        ("knowledge", "0003_chunk_embedding_vector"),
    ]

    operations = [
        migrations.RunPython(
            copy_embeddings_forward,
            reverse_copy,
        ),
    ]